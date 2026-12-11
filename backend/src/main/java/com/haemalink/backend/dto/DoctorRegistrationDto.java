package com.haemalink.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Registration payload for a clinician. New doctors are always created with
 * {@code PENDING} status and cannot record donor decisions until verified.
 */
public class DoctorRegistrationDto {

    @NotBlank(message = "Doctor full name is required")
    @Size(min = 3, max = 120, message = "Doctor name must be between 3 and 120 characters")
    private String fullName;

    @NotBlank(message = "Email address is required")
    @Email(message = "Please enter a valid email address")
    private String email;

    @NotBlank(message = "Contact phone number is required")
    @Pattern(regexp = "^\\+?[0-9\\s-]{10,15}$", message = "Enter a valid 10-digit telephone number")
    private String phone;

    @NotBlank(message = "Medical registration number is required")
    @Size(max = 80, message = "Medical registration number is too long")
    private String regNumber;

    @NotBlank(message = "Specialization is required")
    @Size(max = 120, message = "Specialization is too long")
    private String specialization;

    private Long hospitalId;

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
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

    public String getRegNumber() {
        return regNumber;
    }

    public void setRegNumber(String regNumber) {
        this.regNumber = regNumber;
    }

    public String getSpecialization() {
        return specialization;
    }

    public void setSpecialization(String specialization) {
        this.specialization = specialization;
    }

    public Long getHospitalId() {
        return hospitalId;
    }

    public void setHospitalId(Long hospitalId) {
        this.hospitalId = hospitalId;
    }
}
