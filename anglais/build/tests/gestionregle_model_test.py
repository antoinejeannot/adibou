"""Model of BA_LIBMO "GestionRegle" (dis/BA_LIBMO.txt @7997-8539) fed with the frame byte that
ScummVM's mult_v2 writes, without and with patch 0102. A hub video completes when the script's
counter reaches frameCount - 1.  usage: python3 -I tests/gestionregle_model_test.py"""


def script_completes(byte_seq, frame_count):
    cur = 0
    for b in byte_seq:  # one GestionRegle call per frame
        if cur < 255:
            prev, cur = cur, b
            if cur - prev < 0:
                cur += 255
        else:
            cur = b + 255
        if cur >= frame_count - 1:
            return True, cur
    return False, cur


def bytes_written(n, patched):
    seq = [f & 0xFF for f in range(n)]  # frames 0..n-1 while playing
    end = (n - 1) & 0xFF  # newCycleAnim: frame-- on the last cycle
    if patched and n > 256:
        end = (n & 0xFF) if n < 512 else 0xFF
    return seq[:-1] + [end] + [end] * 3  # the object then stays paused on that frame


ok = True
for n in (200, 256, 257, 261, 325, 332, 511, 512, 528):
    before = script_completes(bytes_written(n, False), n)
    after = script_completes(bytes_written(n, True), n)
    expect = (
        n < 512
    )  # from 512 frames the script cannot count that far (max 510), with any byte
    good = after[0] == expect
    ok &= good
    print(
        f"{'ok  ' if good else 'FAIL'} {n:3d} frames: upstream {'completes' if before[0] else 'HANGS (counter ' + str(before[1]) + ')':28s}"
        f" patched {'completes' if after[0] else 'cannot complete (counter ' + str(after[1]) + ')'}"
    )
raise SystemExit(0 if ok else 1)
