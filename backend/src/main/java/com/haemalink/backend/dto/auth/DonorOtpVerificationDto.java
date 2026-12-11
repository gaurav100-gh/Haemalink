package com.haemalink.backend.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Payload to verify an active OTP and complete account linking for a donor.
 */
public class DonorOtpVerificationDto {

    @NotBlank(message = "Donor reference ID is required.")
    private String donorReferenceId;

    @NotBlank(message = "Verification code (OTP) is required.")
    @Pattern(regexp = "^[0-9]{6}$", message = "Verification code must be exactly 6 numeric digits.")
    private String otpCode;

    public DonorOtpVerificationDto() {
    }

    public DonorOtpVerificationDto(String donorReferenceId, String otpCode) {
        this.donorReferenceId = donorReferenceId;
        this.otpCode = otpCode;
    }

    public String getDonorReferenceId() {
        return donorReferenceId;
    }

    public void setDonorReferenceId(String donorReferenceId) {
        this.donorReferenceId = donorReferenceId;
    }

    public String getOtpCode() {
        return otpCode;
    }

    public void setOtpCode(String otpCode) {
        this.otpCode = otpCode;
    }
}
