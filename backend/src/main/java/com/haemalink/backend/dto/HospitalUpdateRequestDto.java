package com.haemalink.backend.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Permitted profile update fields for an authenticated hospital.
 * Note: Core registration number and institutional identity are immutable by hospital
 * without Super Admin accreditation review.
 */
public class HospitalUpdateRequestDto {

    @NotBlank(message = "Contact phone number is required")
    private String phone;

    @NotBlank(message = "Physical address is required")
    private String address;

    @NotBlank(message = "Authorized contact person name is required")
    private String contactPerson;

    private Boolean bloodBankAvailable;

    public HospitalUpdateRequestDto() {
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

    public String getContactPerson() {
        return contactPerson;
    }

    public void setContactPerson(String contactPerson) {
        this.contactPerson = contactPerson;
    }

    public Boolean getBloodBankAvailable() {
        return bloodBankAvailable;
    }

    public void setBloodBankAvailable(Boolean bloodBankAvailable) {
        this.bloodBankAvailable = bloodBankAvailable;
    }
}
