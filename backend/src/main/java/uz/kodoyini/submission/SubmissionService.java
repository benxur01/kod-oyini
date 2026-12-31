package uz.kodoyini.submission;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;
import uz.kodoyini.game.Game;
import uz.kodoyini.game.GameEngine;
import uz.kodoyini.game.GameRepository;
import uz.kodoyini.game.GameSignals.AnswersChanged;
import uz.kodoyini.game.GameStatus;
import uz.kodoyini.game.GameTask;
import uz.kodoyini.game.GameTaskRepository;
import uz.kodoyini.game.Player;
import uz.kodoyini.game.PlayerPrincipal;
import uz.kodoyini.game.PlayerRepository;
import uz.kodoyini.judge.JudgeResult;
import uz.kodoyini.quiz.TaskContent;
import uz.kodoyini.submission.SubmissionDtos.SubmissionInput;
import uz.kodoyini.submission.SubmissionDtos.SubmissionItem;
import uz.kodoyini.submission.SubmissionDtos.TaskSubmissions;

@Service
public class SubmissionService {

    private final SubmissionRepository submissions;
    private final GameRepository games;
    private final GameTaskRepository gameTasks;
    private final PlayerRepository players;
    private final GameEngine engine;
    private final ApplicationEventPublisher events;

    SubmissionService(SubmissionRepository submissions, GameRepository games, GameTaskRepository gameTasks,
            PlayerRepository players, GameEngine engine, ApplicationEventPublisher events) {
        this.submissions = submissions;
        this.games = games;
        this.gameTasks = gameTasks;
        this.players = players;
        this.engine = engine;
        this.events = events;
    }

    /** Javob bazaga yozildi, endi tekshirish kerak. */
    public record Queued(UUID submissionId) {
    }

    /** @param receivedAt so'rov kelgan vaqt, qulf kutilishidan oldin olinadi */
    @Transactional
    public void submit(UUID gameId, PlayerPrincipal principal, SubmissionInput input, Instant receivedAt) {
        if (!principal.gameId().equals(gameId)) {
            throw ApiException.notFound();
        }
        if (!input.skip() && input.code() == null && input.answer() == null) {
            throw ApiException.validation("code", "To'ldirilishi shart.");
        }
        // Takror yuborilgan javob o'yin qatorini qulflamaydi: qulfda butun sinfning javoblari navbat kutadi.
        if (submissions.existsByGameIdAndPlayerIdAndGameTaskId(gameId, principal.playerId(), input.gameTaskId())) {
            return;
        }
        Game game = games.lockById(gameId).orElseThrow(ApiException::notFound);
        UUID playerId = players.findActive(gameId, principal.playerId()).map(Player::getId)
                .orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));
        GameTask task = gameTasks.findByIdAndGameId(input.gameTaskId(), gameId).orElseThrow(ApiException::notFound);
        // Yana: birinchisi qulf kutilayotganda yozilgan bo'lishi mumkin, savol esa shu bilan yopilgan.
        if (submissions.existsByGameIdAndPlayerIdAndGameTaskId(gameId, playerId, task.getId())) {
            return;
        }
        TaskContent content = task.getContent();
        requireKind(content, input);
        requireOpen(game, task, receivedAt);

        UUID id = UUID.randomUUID();
        int inserted;
        if (content.type().isChoice()) {
            // Shu yerning o'zida baholanadi, tekshiruvchiga bormaydi. Natija REVEAL gacha hech kimga aytilmaydi.
            boolean correct = content.isCorrect(input.answer());
            inserted = submissions.insertOnce(id, gameId, playerId, task.getId(), "", input.answer(),
                    (correct ? SubmissionStatus.CORRECT : SubmissionStatus.WRONG).name(), correct ? 1 : 0,
                    task.testCount(), receivedAt);
        } else {
            SubmissionStatus status = input.skip() ? SubmissionStatus.SKIPPED : SubmissionStatus.PENDING;
            inserted = submissions.insertOnce(id, gameId, playerId, task.getId(), input.skip() ? "" : input.code(),
                    null, status.name(), 0, task.testCount(), receivedAt);
            if (inserted == 1 && status == SubmissionStatus.PENDING) {
                events.publishEvent(new Queued(id));
            }
        }
        if (inserted == 0) {
            return;
        }
        events.publishEvent(new AnswersChanged(gameId));
        engine.onSubmission(game);
    }

    /** Tekshiruvchi javobini yozadi. Kechikkan yoki takroriy natija hech narsani o'zgartirmaydi. */
    @Transactional
    public void grade(UUID submissionId, JudgeResult result) {
        UUID gameId = submissions.findGameId(submissionId).orElse(null);
        if (gameId == null) {
            return;
        }
        Game game = games.lockById(gameId).orElseThrow();
        Submission submission = submissions.findById(submissionId).orElseThrow();
        if (submission.isPending()) {
            submission.grade(result);
            engine.onGraded(game);
        }
    }

    @Transactional(readOnly = true)
    public TaskSubmissions list(UUID gameId, UUID teacherId, UUID gameTaskId) {
        Game game = games.findByIdAndTeacherId(gameId, teacherId).orElseThrow(ApiException::notFound);
        GameTask task = gameTasks.findByIdAndGameId(gameTaskId, gameId).orElseThrow(ApiException::notFound);
        if (task.getRevealedAt() == null) {
            throw new ApiException(ErrorCode.WRONG_PHASE);
        }
        Map<UUID, Player> active = players.findActive(game.getId()).stream()
                .collect(Collectors.toMap(Player::getId, Function.identity()));
        List<SubmissionItem> items = submissions.findByGameTaskId(gameTaskId).stream()
                .filter(s -> active.containsKey(s.getPlayerId()))
                .map(s -> SubmissionItem.of(s, active.get(s.getPlayerId())))
                .sorted(Comparator.comparing(SubmissionItem::nickname, String.CASE_INSENSITIVE_ORDER))
                .toList();
        return new TaskSubmissions(task.getId(), task.getContent().title(), task.getContent().solution(), items);
    }

    /** Test savoliga faqat javob raqami, kod savoliga faqat kod yoki o'tkazish. */
    private static void requireKind(TaskContent content, SubmissionInput input) {
        if (!content.type().isChoice()) {
            if (!input.skip() && input.code() == null) {
                throw ApiException.validation("code", "To'ldirilishi shart.");
            }
        } else if (input.answer() == null || input.answer() >= content.answers().size()) {
            throw ApiException.validation("answer", "Bunday javob yo'q.");
        }
    }

    private static void requireOpen(Game game, GameTask task, Instant receivedAt) {
        if (game.getStatus() == GameStatus.FINISHED) {
            throw new ApiException(ErrorCode.GAME_OVER);
        }
        boolean current = task.getPosition() == game.getCurrentIndex();
        if (current && game.getStatus().isAnswering()) {
            if (receivedAt.isAfter(game.acceptUntil())) {
                throw new ApiException(ErrorCode.TOO_LATE);
            }
            return;
        }
        throw new ApiException(task.getOpenedAt() != null ? ErrorCode.TOO_LATE : ErrorCode.WRONG_PHASE);
    }
}
