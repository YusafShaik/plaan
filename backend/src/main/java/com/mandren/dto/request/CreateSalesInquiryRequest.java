package com.mandren.dto.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class CreateSalesInquiryRequest {

    @NotBlank(message = "Full name is required")
    @Size(max = 120)
    private String fullName;

    @NotBlank(message = "Work email is required")
    @Email(message = "Please enter a valid work email address")
    @Size(max = 160)
    private String workEmail;

    @NotBlank(message = "Company name is required")
    @Size(max = 160)
    private String company;

    @Size(max = 40)
    private String phone;

    @Size(max = 120)
    private String workflow;

    @Size(max = 40)
    private String teamSize;

    @Size(max = 4000)
    private String notes;
}
