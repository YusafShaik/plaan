package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "gst_gsp_configs")
public class GstGspConfig extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false, unique = true)
    private Organization organization;

    /** SANDBOX, CLEARTAX, MASTERGST */
    @Column(nullable = false, length = 30)
    @Builder.Default
    private String provider = "SANDBOX";

    /** SANDBOX or PRODUCTION */
    @Column(nullable = false, length = 20)
    @Builder.Default
    private String environment = "SANDBOX";

    @Column(name = "api_base_url", length = 255)
    private String apiBaseUrl;

    @Column(name = "client_id", length = 255)
    private String clientId;

    @Convert(converter = com.mandren.util.SecretColumnConverter.class)
    @Column(name = "client_secret", length = 1024)
    private String clientSecret;

    @Column(length = 20)
    private String gstin;
}
