package com.quickdrop.dto;


import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class TransferCompletionRequest {

    @NotBlank
    @Size(max = 255)
    private String fileName;

    @NotNull
    @PositiveOrZero
    private Long fileSize;

    @Size(max = 100)
    private String mimeType;

    @NotNull
    @PositiveOrZero
    private Integer transferDurationSeconds;

    @NotNull
    @PositiveOrZero
    private Long averageSpeed;
}
