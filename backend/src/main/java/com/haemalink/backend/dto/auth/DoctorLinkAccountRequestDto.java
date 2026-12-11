package com.haemalink.backend.dto.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Payload submitted by an authenticated doctor user to claim/link an existing legacy doctor record.
 * Official medical credentials must match the existing doctor record to prevent unauthorized claiming.
 */
public class DoctorLinkAccountRequestDto {

    @NotBlank(message = "Doctor reference ID is required")
    @Size(max = 32, message = "Doctor reference ID is too long")
    private String doctorReferenceId;

    @NotBlank(message = "Medical registration / license number is required")
    @Size(max = 80, message = "Medical registration number is too long")
    private String regNumber;

    @NotBlank(message = "Official contact email is required")
    @Email(message = "Please enter a valid email address")
    private String email;

    @NotBlank(message = "Contact phone number is required")
    private String phone;

    public DoctorLinkAccountRequestDto() {
    }

    public DoctorLinkAccountRequestDto(String doctorReferenceId, String regNumber, String email, String phone) {
        this.doctorReferenceId = doctorReferenceId;
        this.regNumber = regNumber;
        this.email = email;
        this.phone = phone;
    }

    public String getDoctorReferenceId() {
        return doctorReferenceId;
    }

    public void setDoctorReferenceId(String doctorReferenceId) {
        this.doctorReferenceId = doctorReferenceId;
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
