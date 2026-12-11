package com.haemalink.backend.dto.auth;

import jakarta.validation.constraints.NotBlank;

/**
 * Request DTO for securely linking an authenticated hospital user account
 * to an existing unlinked clinical hospital record using official credentials.
 */
public class HospitalLinkAccountRequestDto {

    @NotBlank(message = "Hospital reference ID is required (e.g. HOSP-1234)")
    private String hospitalReferenceId;

    @NotBlank(message = "Clinical establishment license / registration number is required")
    private String regNumber;

    @NotBlank(message = "Official registered hospital email is required")
    private String email;

    @NotBlank(message = "Official registered phone number is required")
    private String phone;

    public HospitalLinkAccountRequestDto() {
    }

    public HospitalLinkAccountRequestDto(String hospitalReferenceId, String regNumber, String email, String phone) {
        this.hospitalReferenceId = hospitalReferenceId;
        this.regNumber = regNumber;
        this.email = email;
        this.phone = phone;
    }

    public String getHospitalReferenceId() {
        return hospitalReferenceId;
    }

    public void setHospitalReferenceId(String hospitalReferenceId) {
        this.hospitalReferenceId = hospitalReferenceId;
    }

    public String getRegNumber() {
        return regNumber;
    }

    public void setRegNumber(String regNumber) {
        this.regNumber = regNumber;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }
}
