package com.haemalink.backend.dto.auth;

import jakarta.validation.constraints.*;

/**
 * Intake payload for registering a new volunteer donor account.
 * Combines account credentials (User) and clinical donor profile information (Donor).
 */
public class DonorAccountRegistrationDto {

    @NotBlank(message = "Username is required.")
    @Size(min = 3, max = 50, message = "Username must be between 3 and 50 characters.")
    @Pattern(regexp = "^[a-zA-Z0-9_.-]+$", message = "Username can only contain letters, numbers, underscores, dots, and hyphens.")
    private String username;

    @NotBlank(message = "Email address is required.")
    @Email(message = "Email must be valid.")
    private String email;

    @NotBlank(message = "Password is required.")
    @Size(min = 8, max = 100, message = "Password must be at least 8 characters long.")
    private String password;

    @NotBlank(message = "Full legal name is required.")
    private String fullName;

    @NotBlank(message = "Phone number is required.")
    private String phone;

    @NotNull(message = "Age is required.")
    @Min(value = 18, message = "Donors must be at least 18 years old.")
    @Max(value = 65, message = "Donors must be at most 65 years old for regular donation eligibility.")
    private Integer age;

    @NotBlank(message = "Gender is required.")
    private String gender;

    @NotBlank(message = "Blood group (e.g. A+, B-, O+) is required.")
    private String bloodGroup;

    @NotBlank(message = "City is required.")
    private String city;

    @NotBlank(message = "Location / area is required.")
    private String location;

    private String lastDonated;

    @NotNull(message = "Consent agreement is required.")
    @AssertTrue(message = "You must agree to the volunteer donation terms and clinical screening.")
    private Boolean consentAgreed;

    public DonorAccountRegistrationDto() {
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

    public Integer getAge() {
        return age;
    }

    public void setAge(Integer age) {
        this.age = age;
    }

    public String getGender() {
        return gender;
    }

    public void setGender(String gender) {
        this.gender = gender;
    }

    public String getBloodGroup() {
        return bloodGroup;
    }

    public void setBloodGroup(String bloodGroup) {
        this.bloodGroup = bloodGroup;
    }

    public String getCity() {
        return city;
    }

    public void setCity(String city) {
        this.city = city;
    }

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = location;
    }

    public String getLastDonated() {
        return lastDonated;
    }

    public void setLastDonated(String lastDonated) {
        this.lastDonated = lastDonated;
    }

    public Boolean getConsentAgreed() {
        return consentAgreed;
    }

    public void setConsentAgreed(Boolean consentAgreed) {
        this.consentAgreed = consentAgreed;
    }
}
