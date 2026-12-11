package com.haemalink.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public class HospitalRegistrationDto {

    @NotBlank(message = "Hospital or medical center legal name is required")
    @Size(min = 3, max = 150, message = "Hospital name must be between 3 and 150 characters")
    private String hospitalName;

    @NotBlank(message = "Hospital clinical establishment registration / license no. is required")
    @Size(max = 80, message = "Registration number must be at most 80 characters")
    private String regNumber;

    @NotBlank(message = "Official institutional email is required")
    @Email(message = "Please enter a valid email address")
    @Size(max = 120, message = "Email must be at most 120 characters")
    private String email;

    @NotBlank(message = "Emergency desk hotline number is required")
    @Pattern(regexp = "^\\+?[0-9\\s-]{8,20}$", message = "Enter a valid telephone number")
    private String phone;

    @NotBlank(message = "Full hospital campus address is required")
    @Size(max = 255, message = "Address must be at most 255 characters")
    private String address;

    @NotBlank(message = "City is required")
    @Size(max = 80, message = "City must be at most 80 characters")
    private String city;

    @NotBlank(message = "Medical Director or Blood Bank In-charge name is required")
    @Size(max = 120, message = "Contact person must be at most 120 characters")
    private String contactPerson;

    @NotBlank(message = "Facility type is required")
    @Size(max = 100, message = "Facility type must be at most 100 characters")
    private String hospitalType;

    public HospitalRegistrationDto() {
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
}
