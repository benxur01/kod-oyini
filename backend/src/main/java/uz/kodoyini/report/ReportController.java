package uz.kodoyini.report;

import jakarta.validation.constraints.Pattern;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import uz.kodoyini.auth.TeacherId;

@RestController
class ReportController {

    private static final MediaType CSV = new MediaType("text", "csv", StandardCharsets.UTF_8);

    private final ReportService reports;

    ReportController(ReportService reports) {
        this.reports = reports;
    }

    @GetMapping("/api/games/{id}/report")
    ResponseEntity<Object> report(@TeacherId UUID teacherId, @PathVariable UUID id,
            @RequestParam(defaultValue = "players") @Pattern(regexp = "players|tasks", message = "players yoki tasks bo'lishi kerak.")
            String view, @RequestHeader(name = HttpHeaders.ACCEPT, required = false) List<String> accept) {
        Report report = reports.report(id, teacherId);
        if (!wantsCsv(accept)) {
            return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(report);
        }
        return ResponseEntity.ok()
                .contentType(CSV)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(ReportCsv.fileName(report)).build().toString())
                .body((view.equals("tasks") ? ReportCsv.tasks(report) : ReportCsv.players(report))
                        .getBytes(StandardCharsets.UTF_8));
    }

    private static boolean wantsCsv(List<String> accept) {
        return accept != null && MediaType.parseMediaTypes(accept).stream()
                .anyMatch(type -> type.equalsTypeAndSubtype(CSV));
    }
}
