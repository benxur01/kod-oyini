package uz.kodoyini.game;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import uz.kodoyini.auth.TeacherId;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ClientIp;
import uz.kodoyini.common.RateLimiter;
import uz.kodoyini.game.GameDtos.Command;
import uz.kodoyini.game.GameDtos.CreateGame;
import uz.kodoyini.game.GameDtos.CreatedGame;
import uz.kodoyini.game.GameDtos.GamePage;
import uz.kodoyini.game.GameDtos.JoinRequest;
import uz.kodoyini.game.GameDtos.JoinResponse;
import uz.kodoyini.game.GameDtos.LockRequest;
import uz.kodoyini.game.GameDtos.PinInfo;
import uz.kodoyini.game.GameDtos.RemovePlayers;
import uz.kodoyini.game.GameDtos.SettingsInput;
import uz.kodoyini.game.GameDtos.StateResponse;
import uz.kodoyini.judge.Judge;

@RestController
@RequestMapping("/api/games")
class GameController {

    private final GameService games;
    private final StateService states;
    private final Presence presence;
    private final Judge judge;
    private final RateLimiter limiter;
    private final ClientIp clientIp;

    GameController(GameService games, StateService states, Presence presence, Judge judge, RateLimiter limiter,
            ClientIp clientIp) {
        this.games = games;
        this.states = states;
        this.presence = presence;
        this.judge = judge;
        this.limiter = limiter;
        this.clientIp = clientIp;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    CreatedGame create(@TeacherId UUID teacherId, @Valid @RequestBody CreateGame body) {
        return games.create(teacherId, body.quizId(), body.settingsOrDefault());
    }

    /** @param state "open", "finished" yoki berilmasa ikkalasi */
    @GetMapping
    GamePage list(@TeacherId UUID teacherId,
            @RequestParam(required = false) @Pattern(regexp = "open|finished", message = "open yoki finished bo'lishi kerak.")
            String state,
            @RequestParam(required = false) UUID quizId,
            @RequestParam(defaultValue = "0") @Min(0) @Max(100_000) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return games.list(teacherId, state, quizId, page, size);
    }

    /** O'quvchi taxallus yozishidan oldin: shu PIN bilan kirish mumkinmi. Tana faqat taxallusni sayt bersa. */
    @GetMapping("/pin/{pin}")
    ResponseEntity<PinInfo> checkPin(@PathVariable String pin, @RequestParam(required = false) String code,
            HttpServletRequest request) {
        return games.checkPin(pin, code, clientIp.of(request)) ? ResponseEntity.ok(new PinInfo(true))
                : ResponseEntity.noContent().build();
    }

    @PostMapping("/join")
    @ResponseStatus(HttpStatus.CREATED)
    JoinResponse join(@Valid @RequestBody JoinRequest body, HttpServletRequest request) {
        return games.join(body, clientIp.of(request));
    }

    @GetMapping("/{id}/state")
    StateResponse state(Authentication authentication, @PathVariable UUID id) {
        if (authentication.getPrincipal() instanceof PlayerPrincipal player) {
            limiter.onPlayerState(player.playerId());
            return states.forPlayer(id, player);
        }
        return states.forTeacher(id, UUID.fromString(authentication.getName()), presence.flags(id), judge.isWorking());
    }

    @PostMapping("/{id}/start")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void start(@TeacherId UUID teacherId, @PathVariable UUID id, @Valid @RequestBody Command command) {
        games.start(teacherId, id, command);
    }

    @PostMapping("/{id}/stop")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void stop(@TeacherId UUID teacherId, @PathVariable UUID id, @Valid @RequestBody Command command) {
        games.stop(teacherId, id, command);
    }

    @PostMapping("/{id}/next")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void next(@TeacherId UUID teacherId, @PathVariable UUID id, @Valid @RequestBody Command command) {
        games.next(teacherId, id, command);
    }

    @PostMapping("/{id}/end")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void end(@TeacherId UUID teacherId, @PathVariable UUID id, @Valid @RequestBody Command command) {
        games.end(teacherId, id, command);
    }

    @PutMapping("/{id}/lock")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void lock(@TeacherId UUID teacherId, @PathVariable UUID id, @Valid @RequestBody LockRequest body) {
        games.setLocked(teacherId, id, body.locked());
    }

    /** Lobbida hammasi, o'yin paytida faqat avtomatik davom etish almashadi. */
    @PutMapping("/{id}/settings")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeSettings(@TeacherId UUID teacherId, @PathVariable UUID id, @Valid @RequestBody SettingsInput body) {
        games.changeSettings(teacherId, id, body.toSettings());
    }

    @DeleteMapping("/{id}/players/{playerId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void kick(@TeacherId UUID teacherId, @PathVariable UUID id, @PathVariable UUID playerId) {
        games.kick(teacherId, id, playerId);
    }

    @PostMapping("/{id}/players/remove")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void kickAll(@TeacherId UUID teacherId, @PathVariable UUID id, @Valid @RequestBody RemovePlayers body) {
        games.kickAll(teacherId, id, body.playerIds());
    }

    /** Hisobotni o'chirish, faqat tugagan o'yin. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@TeacherId UUID teacherId, @PathVariable UUID id) {
        games.delete(teacherId, id);
    }

    @PostMapping("/{id}/ready")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void ready(@AuthenticationPrincipal PlayerPrincipal player, @PathVariable UUID id) {
        if (!player.gameId().equals(id)) {
            throw ApiException.notFound();
        }
        limiter.onPlayerReady(player.playerId());
        presence.ready(id, player.playerId());
    }
}
