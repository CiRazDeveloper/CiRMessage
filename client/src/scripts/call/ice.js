/**
 * How the browsers find each other. Uses the variables from client/.env:
 * a STUN server tells a browser its public address, a TURN server passes the data on if no
 * direct connection is possible. Without them, calls only work in the same network.
 */

const {
    VITE_STUN_URL,
    VITE_TURN_URL_UDP,
    VITE_TURN_URL_TCP,
    VITE_TURN_USERNAME,
    VITE_TURN_CREDENTIAL,
    VITE_ICE_TRANSPORT_POLICY
} = import.meta.env;

/** Accepts addresses with and without "stun:" or "turn:" at the beginning. */
const toUrl = (address, scheme) =>
    /^(stun|turn)s?:/.test(address) ? address : `${scheme}:${address}`;

/** Configuration for RTCPeerConnection. */
export function getIceConfig() {
    const turnUrls = [VITE_TURN_URL_UDP, VITE_TURN_URL_TCP].filter(Boolean);
    const iceServers = [];

    if (VITE_STUN_URL) iceServers.push({ urls: toUrl(VITE_STUN_URL, "stun") });

    if (turnUrls.length > 0) {
        iceServers.push({
            urls: turnUrls.map((url) => toUrl(url, "turn")),
            username: VITE_TURN_USERNAME ?? "",
            credential: VITE_TURN_CREDENTIAL ?? ""
        });
    }

    return {
        iceServers,
        // "relay" always uses the TURN server, which hides the IP addresses of the users
        iceTransportPolicy: VITE_ICE_TRANSPORT_POLICY === "relay" ? "relay" : "all"
    };
}
