package com.haemalink.backend.dto.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Registration DTO for institutional hospital user accounts and hospital profiles.
 */
public class HospitalAccountRegistrationDto {

    @NotBlank(message = "Username is required")
    @Size(min = 3, max = 50, message = "Username must be between 3 and 50 characters")
    private String username;

    @NotBlank(message = "Email is required")
    @Email(message = "Invalid email format")
    private String email;

    @NotBlank(message = "Password is required")
    @Size(min = 8, max = 100, message = "Password must be at least 8 characters")
    private String password;

    @NotBlank(message = "Hospital name is required")
    @Size(min = 3, max = 150, message = "Hospital name must be between 3 and 150 characters")
    private String hospitalName;

    @NotBlank(message = "Registration or license number is required")
    @Size(min = 3, max = 80, message = "Registration number must be between 3 and 80 characters")
    private String regNumber;

    @NotBlank(message = "Official contact phone number is required")
    private String phone;

    @NotBlank(message = "Physical establishment address is required")
    private String address;

    @NotBlank(message = "City is required")
    private String city;

    @NotBlank(message = "Contact person / authorized representative name is required")
    private String contactPerson;

    @NotBlank(message = "Hospital type is required")
    private String hospitalType;

    private Boolean bloodBankAvailable = true;

    public HospitalAccountRegistrationDto() {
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

    public String getHospitalName() {
        return hospitalName;
    }

    public void setHospitalName(String hospitalName) {
        this.hospitalName = hospitalName;
    }

    public String getRegNumber() {
        return regNumber;
    }

    public void setRegNumber(String regNumber) {
        this.regNumber = regNumber;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getAddress() {
        return address;
    }

    public void setAddress(String address) {
        this.address = address;
    }

    public String getCity() {
        return city;
    }

    public void setCity(String city) {
        this.city = city;
    }

    public String getContactPerson() {
        return contactPerson;
    }

    public void setContactPerson(String contactPerson) {
        this.contactPerson = contactPerson;
    }

    public String getHospitalType() {
        return hospitalType;
    }

    public void setHospitalType(String hospitalType) {
        this.hospitalType = hospitalType;
    }

    public Boolean getBloodBankAvailable() {
        return bloodBankAvailable;
    }

    public void setBloodBankAvailable(Boolean bloodBankAvailable) {
        this.bloodBankAvailable = bloodBankAvailable;
    }
}
