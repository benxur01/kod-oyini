package uz.kodoyini.quiz;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Test savolining bitta javobi. {@code correct} natija chiqquncha o'quvchiga hech qanday yo'l bilan ko'rsatilmaydi. */
public record Answer(@NotBlank @Size(max = 120) String text, boolean correct) {
}
