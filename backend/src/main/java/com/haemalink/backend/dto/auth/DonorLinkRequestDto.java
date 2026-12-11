package com.haemalink.backend.dto.auth;

import jakarta.validation.constraints.NotBlank;

/**
 * Payload to initiate ownership verification and OTP generation for linking
 * an authenticated donor account to an unlinked clinical donor record.
 */
public class DonorLinkRequestDto {

    @NotBlank(message = "Donor reference ID is required (e.g. DNR-1234).")
    private String donorReferenceId;

    @NotBlank(message = "Registered donor email is required.")
    private String email;

    @NotBlank(message = "Registered donor phone number is required.")
    private String phone;

    public DonorLinkRequestDto() {
    }

    public DonorLinkRequestDto(String donorReferenceId, String email, String phone) {
        this.donorReferenceId = donorReferenceId;
        this.email = email;
        this.phone = phone;
    }

    public String getDonorReferenceId() {
        return donorReferenceId;
    }

    public void setDonorReferenceId(String donorReferenceId) {
        this.donorReferenceId = donorReferenceId;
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
