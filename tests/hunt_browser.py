"""Exercise the actual decoder and CSV round-trip at a nested Pages URL."""
import io
import math
import struct
import wave
from playwright.sync_api import expect


def test_clip():
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav:
        wav.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
        wav.writeframes(b"".join(
            struct.pack("<h", int(5600*math.sin(2*math.pi*150*i/16000)) if 0.5 <= i/16000 % 2 < 1 else 0)
            for i in range(16000 * 8)))
    return buffer.getvalue()


def check_hunt(page, out, w):
    page.locator(".hum-card a").click()
    expect(page.locator("#period")).to_have_text("Every 54 s")
    expect(page.locator("#next")).to_have_text("04:36")
    assert page.locator('script[src="/assets/tool-metrics.js"]').count() == 1
    assert page.locator('body').get_attribute('data-tool-id') == 'blinklog'
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.screenshot(path=str(out/f"hum-{w}.png"),full_page=True)
    page.click("#pin")
    page.locator("#chart").press("ArrowRight")
    expect(page.locator("#selection")).to_contain_text("01:00")
    page.locator("#bursts input").nth(2).uncheck()
    expect(page.locator("#period")).to_have_text("Uneven gaps")
    page.click("#reset")
    page.get_by_role("button",name="Quick chirps").click()
    expect(page.locator("#period")).to_have_text("Every 7 s")
    expect(page.locator("#compared")).to_contain_text("47 s")
    page.set_input_files("#file", {"name":"room.wav", "mimeType":"audio/wav", "buffer":test_clip()})
    expect(page.locator("#period")).to_have_text("Every 2 s")
    expect(page.locator("#selection")).to_contain_text("150 Hz")
    page.click("#play")
    expect(page.locator("#play")).to_contain_text("Stop")
    page.click("#play")
    with page.expect_download() as download:
        page.click("#levels")
    data = download.value.path().read_bytes()
    assert len(data.splitlines()) == 81
    page.set_input_files("#file", {"name":"test.csv", "mimeType":"text/csv","buffer":data})
    expect(page.locator("#play")).to_be_disabled()
    expect(page.locator("#period")).to_have_text("Every 2 s")
    page.set_input_files("#file", {"name":"bad.csv", "mimeType":"text/csv", "buffer":b"invalid"})
    expect(page.locator("#status")).to_contain_text("Previous result retained")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
