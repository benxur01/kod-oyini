package uz.kodoyini.game;

import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.function.ToIntFunction;

/** Tartib: ball kamayishi, teng bo'lsa ism alifbosi. */
public final class Ranking {

    private Ranking() {
    }

    public static List<Player> order(Collection<Player> players) {
        return order(players, Player::getScore);
    }

    static List<Player> order(Collection<Player> players, ToIntFunction<Player> score) {
        return players.stream()
                .sorted(Comparator.comparingInt(score).reversed()
                        .thenComparing(Player::getNickname, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    /** Bir pog'ona yuqoridagi o'quvchigacha qolgan ball, birinchida null. */
    static Integer pointsToNext(List<Player> ordered, int position) {
        return position == 0 ? null : ordered.get(position - 1).getScore() - ordered.get(position).getScore();
    }
}
