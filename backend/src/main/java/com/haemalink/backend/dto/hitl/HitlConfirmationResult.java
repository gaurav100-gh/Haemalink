package com.haemalink.backend.dto.hitl;

import com.haemalink.backend.model.HitlTicketStatus;
import java.time.LocalDateTime;

public class HitlConfirmationResult {

    private String ticketReferenceId;
    private String toolName;
    private HitlTicketStatus status;
    private boolean isReplay;
    private Object resultData;
    private String correlationId;
    private LocalDateTime completedAt;

    public HitlConfirmationResult() {
    }

    public HitlConfirmationResult(String ticketReferenceId, String toolName, HitlTicketStatus status,
                                  boolean isReplay, Object resultData, String correlationId, LocalDateTime completedAt) {
        this.ticketReferenceId = ticketReferenceId;
        this.toolName = toolName;
        this.status = status;
        this.isReplay = isReplay;
        this.resultData = resultData;
        this.correlationId = correlationId;
        this.completedAt = completedAt;
    }

    public String getTicketReferenceId() {
        return ticketReferenceId;
    }

    public void setTicketReferenceId(String ticketReferenceId) {
        this.ticketReferenceId = ticketReferenceId;
    }

    public String getToolName() {
        return toolName;
    }

    public void setToolName(String toolName) {
        this.toolName = toolName;
    }

    public HitlTicketStatus getStatus() {
        return status;
    }

    public void setStatus(HitlTicketStatus status) {
        this.status = status;
    }

    public boolean isReplay() {
        return isReplay;
    }

    public void setReplay(boolean replay) {
        isReplay = replay;
    }

    public Object getResultData() {
        return resultData;
    }

    public void setResultData(Object resultData) {
        this.resultData = resultData;
    }

    public String getCorrelationId() {
        return correlationId;
    }

    public void setCorrelationId(String correlationId) {
        this.correlationId = correlationId;
    }

    public LocalDateTime getCompletedAt() {
        return completedAt;
    }

    public void setCompletedAt(LocalDateTime completedAt) {
        this.completedAt = completedAt;
    }
}
