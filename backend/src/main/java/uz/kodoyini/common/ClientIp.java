package uz.kodoyini.common;

import jakarta.servlet.http.HttpServletRequest;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.util.Arrays;
import java.util.HexFormat;
import org.springframework.stereotype.Component;

@Component
public class ClientIp {

    private final boolean trustProxy;

    public ClientIp(AppProperties properties) {
        this.trustProxy = properties.trustProxy();
    }

    /**
     * X-Forwarded-For ni istalgan mijoz o'zi yozib yuborishi mumkin, shuning uchun u faqat ishonchli proksi
     * yoqilganda o'qiladi va undan ham faqat oxirgi (proksi o'zi qo'shgan) manzil olinadi.
     */
    public String of(HttpServletRequest request) {
        if (trustProxy) {
            String header = request.getHeader("X-Forwarded-For");
            if (header != null && !header.isBlank()) {
                return network(header.substring(header.lastIndexOf(',') + 1).strip());
            }
        }
        return network(request.getRemoteAddr());
    }

    /** IPv6 da bitta uyga butun /64 beriladi: manzilni almashtirib cheklovdan qochib bo'lmasin. */
    private static String network(String address) {
        try {
            if (InetAddress.ofLiteral(address) instanceof Inet6Address v6) {
                return HexFormat.of().formatHex(Arrays.copyOf(v6.getAddress(), 8)) + "/64";
            }
        } catch (IllegalArgumentException e) {
            // Proksi kutilmagan narsa yozgan: hisob kaliti sifatida shundayligicha yaraydi.
        }
        return address;
    }
}
