/** The private video room for a call (free Jitsi Meet, in the browser or the Jitsi app). */
export function roomUrl(room: string, kind: string, name: string) {
  const cfg = [`config.prejoinPageEnabled=false`, `config.startWithVideoMuted=${kind === "voice"}`, `config.startAudioOnly=${kind === "voice"}`,
    `userInfo.displayName=${encodeURIComponent(JSON.stringify(name))}`];
  return `https://meet.jit.si/${room}#${cfg.join("&")}`;
}
