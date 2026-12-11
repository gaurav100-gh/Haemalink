package com.haemalink.backend.dto.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Registration payload for a clinician creating an individual user account and doctor profile.
 */
public class DoctorAccountRegistrationDto {

    @NotBlank(message = "Username is required")
    @Size(min = 3, max = 50, message = "Username must be between 3 and 50 characters")
    private String username;

    @NotBlank(message = "Email address is required")
    @Email(message = "Please enter a valid email address")
    private String email;

    @NotBlank(message = "Password is required")
    @Size(min = 8, max = 100, message = "Password must be at least 8 characters")
    private String password;

    @NotBlank(message = "Doctor full name is required")
    @Size(min = 3, max = 120, message = "Doctor name must be between 3 and 120 characters")
    private String fullName;

    @NotBlank(message = "Contact phone number is required")
    @Pattern(regexp = "^\\+?[0-9\\s-]{10,15}$", message = "Enter a valid telephone number (10-15 digits)")
    private String phone;

    @NotBlank(message = "Medical registration / license number is required")
    @Size(max = 80, message = "Medical registration number is too long")
    private String regNumber;

    @NotBlank(message = "Specialization is required")
    @Size(max = 120, message = "Specialization is too long")
    private String specialization;

    @NotNull(message = "Affiliated approved hospital is required")
    private Long hospitalId;

    public DoctorAccountRegistrationDto() {
    }

    public DoctorAccountRegistrationDto(String username, String email, String password, String fullName,
                                        String phone, String regNumber, String specialization, Long hospitalId) {
        this.username = username;
        this.email = email;
        this.password = password;
        this.fullName = fullName;
        this.phone = phone;
        this.regNumber = regNumber;
        this.specialization = specialization;
        this.hospitalId = hospitalId;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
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
