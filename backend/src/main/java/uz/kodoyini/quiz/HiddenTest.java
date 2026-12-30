package uz.kodoyini.quiz;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Yashirin test: o'quvchi kodi va {@code check} birga ishlaydi, chiqqan matn {@code output} ga teng bo'lishi kerak. */
public record HiddenTest(
        @NotBlank @Size(max = 10_000) String check,
        @NotNull @Size(max = 4_000) String output) {
}
