package uz.kodoyini.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

class ClientIpTest {

    private static String ip(boolean trustProxy, String forwardedFor) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("10.0.0.1");
        if (forwardedFor != null) {
            request.addHeader("X-Forwarded-For", forwardedFor);
        }
        return new ClientIp(new AppProperties(List.of(), "", trustProxy)).of(request);
    }

    @Test
    void headerIsIgnoredByDefault() {
        assertThat(ip(false, "6.6.6.6")).isEqualTo("10.0.0.1");
    }

    @Test
    void onlyTheAddressAddedByTheProxyIsTrusted() {
        assertThat(ip(true, "6.6.6.6, 91.1.1.1")).isEqualTo("91.1.1.1");
        assertThat(ip(true, null)).isEqualTo("10.0.0.1");
        assertThat(ip(true, "unknown")).isEqualTo("unknown");
    }

    /** Uydagi bitta kompyuter o'z /64 idan istagan manzilni oladi, hisob esa bitta bo'lishi kerak. */
    @Test
    void ipv6AddressesOfOneNetworkAreCountedTogether() {
        String first = ip(true, "2001:db8:1:2::1");

        assertThat(ip(true, "2001:db8:1:2:ffff:ffff:ffff:ffff")).isEqualTo(first);
        assertThat(ip(true, "2001:db8:1:3::1")).isNotEqualTo(first);
        assertThat(ip(true, "::ffff:91.1.1.1")).isIn("91.1.1.1", "::ffff:91.1.1.1");
    }
}
