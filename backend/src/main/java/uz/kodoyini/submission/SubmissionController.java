package uz.kodoyini.submission;

import jakarta.validation.Valid;
import java.time.Clock;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import uz.kodoyini.auth.TeacherId;
import uz.kodoyini.game.PlayerPrincipal;
import uz.kodoyini.submission.SubmissionDtos.SubmissionInput;
import uz.kodoyini.submission.SubmissionDtos.TaskSubmissions;

@RestController
@RequestMapping("/api/games/{gameId}")
class SubmissionController {

    private final SubmissionService submissions;
    private final Clock clock;

    SubmissionController(SubmissionService submissions, Clock clock) {
        this.submissions = submissions;
        this.clock = clock;
    }

    @PostMapping("/submissions")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void submit(@AuthenticationPrincipal PlayerPrincipal player, @PathVariable UUID gameId,
            @Valid @RequestBody SubmissionInput body) {
        submissions.submit(gameId, player, body, clock.instant());
    }

    @GetMapping("/tasks/{gameTaskId}/submissions")
    TaskSubmissions list(@TeacherId UUID teacherId, @PathVariable UUID gameId, @PathVariable UUID gameTaskId) {
        return submissions.list(gameId, teacherId, gameTaskId);
    }
}
