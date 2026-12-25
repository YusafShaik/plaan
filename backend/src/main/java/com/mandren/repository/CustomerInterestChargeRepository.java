package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import com.mandren.entity.CustomerInterestCharge;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface CustomerInterestChargeRepository extends JpaRepository<CustomerInterestCharge, Long> {

    Optional<CustomerInterestCharge> findByIdAndOrganizationId(Long id, Long organizationId);

    List<CustomerInterestCharge> findByOrganizationIdOrderByAsOfDateDescIdDesc(Long organizationId);

    List<CustomerInterestCharge> findByOrganizationIdAndCustomerIdOrderByAsOfDateDescIdDesc(Long organizationId, Long customerId);

    boolean existsByOrganizationIdAndSalesInvoiceIdAndAsOfDateAndStatusNot(
            Long organizationId, Long salesInvoiceId, LocalDate asOfDate, String status);
}
