package com.haemalink.backend.dto.hitl;

import jakarta.validation.constraints.Size;

public class HitlTicketConfirmRequestDto {

    @Size(max = 64, message = "Idempotency key cannot exceed 64 characters")
    private String idempotencyKey;

    public HitlTicketConfirmRequestDto() {
    }

    public HitlTicketConfirmRequestDto(String idempotencyKey) {
        this.idempotencyKey = idempotencyKey;
    }

    public String getIdempotencyKey() {
        return idempotencyKey;
    }

    public void setIdempotencyKey(String idempotencyKey) {
        this.idempotencyKey = idempotencyKey;
    }
}
