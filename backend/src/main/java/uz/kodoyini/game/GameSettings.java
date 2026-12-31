package uz.kodoyini.game;

import jakarta.persistence.Embeddable;

/**
 * Xona sozlamalari. O'yin boshlangach faqat {@code autoplay} almashadi.
 *
 * @param showText       savol matni telefonda ham ko'rinadi. {@code false}: test savolida telefonda faqat A, B, C, D
 * @param shuffleTasks   savollar tartibi aralashtiriladi
 * @param shuffleAnswers test savolida javoblar tartibi aralashtiriladi, butun xonaga bir xil
 * @param autoplay       natija va reytingdan keyin server o'zi davom ettiradi
 * @param giveNicknames  taxallusni server beradi
 */
@Embeddable
public record GameSettings(boolean showText, boolean shuffleTasks, boolean shuffleAnswers, boolean autoplay,
        boolean giveNicknames) {

    public static final GameSettings DEFAULT = new GameSettings(true, false, false, false, false);

    GameSettings withAutoplay(boolean value) {
        return new GameSettings(showText, shuffleTasks, shuffleAnswers, value, giveNicknames);
    }
}
