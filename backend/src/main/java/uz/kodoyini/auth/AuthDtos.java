package uz.kodoyini.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

/** /api/auth so'rov va javoblari. */
final class AuthDtos {

    private AuthDtos() {
    }

    record RegisterRequest(
            @NotBlank @Email @Size(max = 254) String email,
            @ValidPassword String password,
            @NotBlank @Size(max = 80) String name) {
    }

    record LoginRequest(@NotBlank String email, @NotNull String password) {
    }

    record ForgotRequest(String email) {
    }

    record ResetRequest(@NotBlank String token, @ValidPassword String password) {
    }

    record TeacherResponse(UUID id, String email, String name) {

        static TeacherResponse of(Teacher teacher) {
            return new TeacherResponse(teacher.getId(), teacher.getEmail(), teacher.getName());
        }
    }

    record AuthResponse(String accessToken, Instant expiresAt, TeacherResponse teacher) {
    }
}
