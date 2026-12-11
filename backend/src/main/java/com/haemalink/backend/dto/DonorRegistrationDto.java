package com.haemalink.backend.dto;

import jakarta.validation.constraints.*;

public class DonorRegistrationDto {

    @NotBlank(message = "Full legal name is required")
    @Size(min = 3, message = "Name must be at least 3 characters")
    private String fullName;

    @NotBlank(message = "Email address is required")
    @Email(message = "Please enter a valid email address")
    private String email;

    @NotBlank(message = "Emergency phone number is required")
    @Pattern(regexp = "^\\+?[0-9\\s-]{10,15}$", message = "Enter a valid 10-digit telephone number")
    private String phone;

    @NotNull(message = "Age is required")
    @Min(value = 18, message = "Volunteer donors must be between 18 and 65 years old")
    @Max(value = 65, message = "Volunteer donors must be between 18 and 65 years old")
    private Integer age;

    @NotBlank(message = "Gender is required")
    private String gender;

    @NotBlank(message = "Blood group is required")
    private String bloodGroup;

    @NotBlank(message = "City is required")
    private String city;

    @NotBlank(message = "Locality / Area landmark is required")
    private String location;

    private String lastDonated;

    private String availabilityStatus;

    @NotNull(message = "You must confirm health eligibility and volunteer consent")
    @AssertTrue(message = "You must confirm health eligibility and volunteer consent")
    private Boolean consentAgreed;

    public DonorRegistrationDto() {
    }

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

    public String getAvailabilityStatus() {
        return availabilityStatus;
    }

    public void setAvailabilityStatus(String availabilityStatus) {
        this.availabilityStatus = availabilityStatus;
    }

    public Boolean getConsentAgreed() {
        return consentAgreed;
    }

    public void setConsentAgreed(Boolean consentAgreed) {
        this.consentAgreed = consentAgreed;
    }
}
