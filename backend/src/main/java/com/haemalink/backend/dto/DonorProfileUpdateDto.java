package com.haemalink.backend.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Payload for updating permitted personal donor contact details.
 * Strictly excludes doctor-controlled medical verification fields and blood group.
 */
public class DonorProfileUpdateDto {

    @NotBlank(message = "Phone number is required.")
    private String phone;

    @NotBlank(message = "City is required.")
    private String city;

    @NotBlank(message = "Location / area is required.")
    private String location;

    private String lastDonated;

    public DonorProfileUpdateDto() {
    }

    public DonorProfileUpdateDto(String phone, String city, String location, String lastDonated) {
        this.phone = phone;
        this.city = city;
        this.location = location;
        this.lastDonated = lastDonated;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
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
}
