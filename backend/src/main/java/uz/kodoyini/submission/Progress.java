package uz.kodoyini.submission;

/** Bitta savol bo'yicha: faol o'quvchilar, yuborganlar va javobi baholanganlar soni. */
public record Progress(long players, long submitted, long graded) {

    public boolean allSubmitted() {
        return players > 0 && submitted >= players;
    }

    public boolean allGraded() {
        return graded >= submitted;
    }
}
