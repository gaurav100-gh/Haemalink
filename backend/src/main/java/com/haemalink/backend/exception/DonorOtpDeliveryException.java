package com.haemalink.backend.exception;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
public class DonorOtpDeliveryException extends RuntimeException {
    public DonorOtpDeliveryException(String message) {
        super(message);
    }
}
