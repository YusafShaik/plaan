package com.mandren.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.entity.Organization;
import com.mandren.entity.Role;
import com.mandren.entity.User;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.UserRepository;

@Slf4j
@Component
@Profile("(dev | local | test) & !prod")
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final OrganizationRepository organizationRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final com.mandren.repository.ItemPrefixRepository itemPrefixRepository;
    private final com.mandren.repository.SupplierRepository supplierRepository;
    private final com.mandren.repository.LeadRepository leadRepository;
    private final com.mandren.repository.LeadActivityRepository leadActivityRepository;

    @Override
    @Transactional
    public void run(String... args) {
        // 1. Seed Platform System Tenant & Platform Admin
        if (!userRepository.existsByEmail("platform@mandren.com")) {
            Organization platformOrg = organizationRepository.findBySlug("plaan-platform")
                    .orElseGet(() -> organizationRepository.save(
                            Organization.builder()
                                    .name("Mandren Platform Administration")
                                    .slug("plaan-platform")
                                    .country("Global")
                                    .baseCurrency("USD")
                                    .timeZone("UTC")
                                    .active(true)
                                    .build()
                    ));

            User platformAdmin = User.builder()
                    .organization(platformOrg)
                    .email("platform@mandren.com")
                    .passwordHash(passwordEncoder.encode("admin123"))
                    .fullName("Platform Administrator")
                    .role(Role.ROLE_PLATFORM_ADMIN)
                    .active(true)
                    .build();
            userRepository.save(platformAdmin);

            log.info("Platform Admin created: platform@mandren.com (dev seed — change password before any shared use)");
        }

        // 2. Seed Default Customer Organization & Org Admin
        if (!organizationRepository.existsBySlug("acme-mfg")) {
            Organization acmeOrg = Organization.builder()
                    .name("Acme Manufacturing Corp")
                    .slug("acme-mfg")
                    .country("India")
                    .baseCurrency("INR")
                    .timeZone("Asia/Kolkata")
                    .active(true)
                    .build();
            organizationRepository.save(acmeOrg);

            User defaultOrgAdmin = User.builder()
                    .organization(acmeOrg)
                    .email("admin@mandren.com")
                    .passwordHash(passwordEncoder.encode("admin123"))
                    .fullName("Ravi Kumar")
                    .role(Role.ROLE_ORG_ADMIN)
                    .active(true)
                    .build();
            userRepository.save(defaultOrgAdmin);

            log.info("Customer Org Admin created: admin@mandren.com (Acme Manufacturing Corp, dev seed)");
        }

        // 3. Seed Default Item Prefix for Acme if missing
        organizationRepository.findBySlug("acme-mfg").ifPresent(acmeOrg -> {
            if (!itemPrefixRepository.existsByOrganizationIdAndPrefixIgnoreCase(acmeOrg.getId(), "ITM-")) {
                itemPrefixRepository.save(
                        com.mandren.entity.ItemPrefix.builder()
                                .organization(acmeOrg)
                                .prefix("ITM-")
                                .description("Standard Item")
                                .lastNumber(4L)
                                .paddingDigits(3)
                                .build()
                );
                log.info("Seeded default ITM- prefix for Acme");
            }

            // 4. Seed Initial Suppliers for Acme if none exist
            if (supplierRepository.countByOrganizationId(acmeOrg.getId()) == 0) {
                supplierRepository.save(com.mandren.entity.Supplier.builder()
                        .organization(acmeOrg)
                        .supplierCode("SUP-001")
                        .name("Sri Timber Traders")
                        .contactPerson("Ramesh")
                        .phone("+91 98765 43210")
                        .email("sales@sritimber.com")
                        .address("Plot 12, Peenya Industrial Area, Bengaluru")
                        .taxId("29ABCDE1234F1Z5")
                        .active(true)
                        .build());

                supplierRepository.save(com.mandren.entity.Supplier.builder()
                        .organization(acmeOrg)
                        .supplierCode("SUP-002")
                        .name("Apex Hardware & Fasteners")
                        .contactPerson("Priya Sharma")
                        .phone("+91 98450 11223")
                        .email("info@apexhardware.in")
                        .address("45 GST Road, Guindy, Chennai")
                        .taxId("33AABCA5678G1Z2")
                        .active(true)
                        .build());

                supplierRepository.save(com.mandren.entity.Supplier.builder()
                        .organization(acmeOrg)
                        .supplierCode("SUP-003")
                        .name("National Polymers Ltd")
                        .contactPerson("Anil Verma")
                        .phone("+91 99001 22334")
                        .email("orders@nationalpolymers.com")
                        .address("Sector 58, Phase 2, Noida")
                        .taxId("09AAACN9012H1Z8")
                        .active(true)
                        .build());

                log.info("Seeded default suppliers SUP-001, SUP-002, SUP-003 for Acme");
            }

            // 5. Seed Initial CRM Leads for Acme if none exist
            if (leadRepository.countByOrganizationId(acmeOrg.getId()) == 0) {
                userRepository.findByOrganizationIdAndActiveTrueOrderByFullNameAsc(acmeOrg.getId())
                        .stream()
                        .findFirst()
                        .ifPresent(owner -> {
                            java.time.LocalDate today = java.time.LocalDate.now();
                            String currency = acmeOrg.getBaseCurrency() != null && !acmeOrg.getBaseCurrency().isBlank()
                                    ? acmeOrg.getBaseCurrency()
                                    : "INR";
                            com.mandren.entity.Lead l1 = leadRepository.save(com.mandren.entity.Lead.builder()
                                    .organization(acmeOrg)
                                    .leadCode("LD-001")
                                    .companyName("Deccan Precision Components")
                                    .contactPerson("Vikram Mehta")
                                    .phone("+91 98201 44510")
                                    .email("procurement@deccanprecision.in")
                                    .taxId("27AAACD4321K1Z9")
                                    .billingAddress("Plot 84, Chakan MIDC Phase II, Pune")
                                    .shippingAddress("Plot 84, Chakan MIDC Phase II, Pune")
                                    .stage(com.mandren.entity.LeadStage.QUALIFIED)
                                    .source(com.mandren.entity.LeadSource.TRADE_SHOW)
                                    .owner(owner)
                                    .estimatedValue(new java.math.BigDecimal("480000.00"))
                                    .currency(currency)
                                    .expectedCloseDate(today.plusDays(14))
                                    .nextFollowUpDate(today.minusDays(2))
                                    .nextActionNote("Confirm anodized finish MOQ & lead time")
                                    .notes("Met at IMTEX; interested in quarterly batch supply.")
                                    .build());
                            leadActivityRepository.save(com.mandren.entity.LeadActivity.builder()
                                    .organization(acmeOrg)
                                    .lead(l1)
                                    .type(com.mandren.entity.LeadActivityType.CALL)
                                    .summary("Confirmed annual volume ~1,200 units; awaiting spec sheet.")
                                    .nextFollowUpDate(today.minusDays(2))
                                    .createdBy(owner)
                                    .build());

                            com.mandren.entity.Lead l2 = leadRepository.save(com.mandren.entity.Lead.builder()
                                    .organization(acmeOrg)
                                    .leadCode("LD-002")
                                    .companyName("Kaveri Modular Furniture")
                                    .contactPerson("Neha Kulkarni")
                                    .phone("+91 98860 77812")
                                    .email("neha@kaverimodular.com")
                                    .stage(com.mandren.entity.LeadStage.PROPOSAL)
                                    .source(com.mandren.entity.LeadSource.INBOUND)
                                    .owner(owner)
                                    .estimatedValue(new java.math.BigDecimal("325000.00"))
                                    .currency(currency)
                                    .expectedCloseDate(today.plusDays(7))
                                    .nextFollowUpDate(today)
                                    .nextActionNote("Follow up on quote #Q-104")
                                    .notes("Sent volume pricing for 150 assemblies.")
                                    .build());
                            leadActivityRepository.save(com.mandren.entity.LeadActivity.builder()
                                    .organization(acmeOrg)
                                    .lead(l2)
                                    .type(com.mandren.entity.LeadActivityType.QUOTE_SENT)
                                    .summary("Emailed tiered quotation with 2-week dispatch lead time.")
                                    .nextFollowUpDate(today)
                                    .createdBy(owner)
                                    .build());

                            leadRepository.save(com.mandren.entity.Lead.builder()
                                    .organization(acmeOrg)
                                    .leadCode("LD-003")
                                    .companyName("Western Buildcraft Pvt Ltd")
                                    .contactPerson("Sandeep Nair")
                                    .email("sandeep@westernbuildcraft.in")
                                    .stage(com.mandren.entity.LeadStage.NEW)
                                    .source(com.mandren.entity.LeadSource.WEBSITE)
                                    .owner(owner)
                                    .estimatedValue(new java.math.BigDecimal("150000.00"))
                                    .currency(currency)
                                    .nextFollowUpDate(today.plusDays(1))
                                    .nextActionNote("Initial discovery call")
                                    .build());

                            leadRepository.save(com.mandren.entity.Lead.builder()
                                    .organization(acmeOrg)
                                    .leadCode("LD-004")
                                    .companyName("Sunrise Packaging Systems")
                                    .contactPerson("Karan Joshi")
                                    .phone("+91 97111 65002")
                                    .stage(com.mandren.entity.LeadStage.LOST)
                                    .source(com.mandren.entity.LeadSource.REFERRAL)
                                    .owner(owner)
                                    .estimatedValue(new java.math.BigDecimal("210000.00"))
                                    .currency(currency)
                                    .lostReason("Lead time")
                                    .lostNotes("Needed delivery within 5 days; revisit next quarter.")
                                    .build());

                            log.info("Seeded default CRM leads LD-001..LD-004 for Acme");
                        });
            }
        });
    }
}
