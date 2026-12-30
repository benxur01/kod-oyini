package uz.kodoyini.quiz;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.util.List;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Savol matni va testlari. Quiz savolida ham, uning o'yindagi nusxasida ham bir xil. */
@Embeddable
public record TaskContent(
        String title,
        String statement,
        String starterCode,
        String sampleCheck,
        String sampleOutput,
        @JdbcTypeCode(SqlTypes.JSON) List<HiddenTest> hiddenTests,
        String solution,
        @Column(name = "time_limit") int timeLimitSeconds) {
}
