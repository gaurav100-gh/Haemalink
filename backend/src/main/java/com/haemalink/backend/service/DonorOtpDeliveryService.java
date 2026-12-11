package com.haemalink.backend.service;

/**
 * Service interface for securely dispatching OTP codes to the registered contact
 * details of a donor record. Implementations must ensure that codes are dispatched
 * exclusively to the verified contact points stored in the official donor record.
 */
public interface DonorOtpDeliveryService {

    /**
     * Dispatches the raw OTP code to the stored destination email and phone number.
     * Throws DonorOtpDeliveryException if delivery fails, causing transaction rollback.
     */
    void deliverOtp(String destinationEmail, String destinationPhone, String rawOtp);
}
