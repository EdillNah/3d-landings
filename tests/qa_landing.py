import os
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, ConsoleMessage, Error as PlaywrightError

BASE_URL = os.environ.get("QA_BASE_URL", "http://127.0.0.1:4173")
OUT_DIR = Path(
    os.environ.get(
        "QA_OUT_DIR",
        r"C:\Users\VICTUS\.gemini\antigravity-cli\brain\49b89263-32e8-4a42-9b50-70c780943726\scratch\qa",
    )
)
OUT_DIR.mkdir(parents=True, exist_ok=True)

CHROME_PATH = Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe")


def launch_browser(p):
    args = [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--ignore-gpu-blocklist",
    ]
    if CHROME_PATH.exists():
        return p.chromium.launch(headless=True, executable_path=str(CHROME_PATH), args=args)
    return p.chromium.launch(headless=True, args=args)


def assert_locked_viewport(page, label: str) -> None:
    metrics = page.evaluate(
        """() => {
            const canvases = Array.from(document.querySelectorAll('canvas'));
            const webglCount = canvases.filter((c) => c.getAttribute('aria-hidden') !== 'true').length;
            return {
                scrollW: document.documentElement.scrollWidth,
                innerW: window.innerWidth,
                scrollH: document.documentElement.scrollHeight,
                innerH: window.innerHeight,
                totalCanvases: canvases.length,
                webglCanvases: webglCount,
            };
        }"""
    )
    print(f"[{label}] viewport metrics: {metrics}")
    assert metrics["webglCanvases"] == 1, f"{label}: expected 1 WebGL canvas, got {metrics['webglCanvases']}"
    assert (
        metrics["scrollW"] <= metrics["innerW"]
    ), f"{label}: horizontal overflow {metrics['scrollW']} > {metrics['innerW']}"
    assert (
        metrics["scrollH"] <= metrics["innerH"]
    ), f"{label}: vertical overflow {metrics['scrollH']} > {metrics['innerH']}"


def run_qa() -> int:
    console_errors: list[str] = []
    font_offline_notes: list[str] = []
    page_errors: list[str] = []
    shader_issues: list[str] = []

    def record_console(label: str, msg: ConsoleMessage) -> None:
        text = msg.text
        lower = text.lower()
        if msg.type == "error":
            if "err_name_not_resolved" in lower and not msg.location.get("url", "").startswith(BASE_URL):
                font_offline_notes.append(f"[{label}] external DNS offline: {msg.location.get('url', '')}")
            else:
                console_errors.append(f"[{label}] {text} ({msg.location.get('url', '')})")
        if "shader" in lower and ("error" in lower or "compile" in lower or "fail" in lower):
            shader_issues.append(f"[{label}] {text}")
        if "webgl" in lower and "error" in lower:
            shader_issues.append(f"[{label}] {text}")

    with sync_playwright() as p:
        browser = launch_browser(p)

        # ---- Desktop 1440x900 ----
        context = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        page = context.new_page()

        page.on("console", lambda m: record_console("desktop", m))
        page.on("pageerror", lambda e: page_errors.append(f"[desktop] {e}"))

        page.goto(BASE_URL, wait_until="domcontentloaded")
        page.wait_for_selector("canvas", timeout=15000)
        page.wait_for_timeout(1800)

        assert_locked_viewport(page, "desktop")
        assert "Arca." in page.title(), f"Expected Arca. in title, got '{page.title()}'"

        studio_btn = page.get_by_role("button", name=re.compile(r"^Studio\b"))
        settings_btn = page.get_by_role("button", name="Toggle studio settings sidebar")
        sidebar = page.locator("#settings-sidebar")
        hero_layer = page.get_by_test_id("hero-title-layer")
        hero_heading = page.locator('[data-gsap="hero"]')

        assert studio_btn.is_visible(), "Studio button should be visible"
        assert settings_btn.get_attribute("aria-expanded") == "false", "Sidebar should start closed"
        assert sidebar.get_attribute("aria-hidden") == "true", "Sidebar aria-hidden should start true"
        assert sidebar.get_attribute("inert") is not None, "Closed sidebar must be inert"

        closed_box = hero_heading.bounding_box()
        assert closed_box is not None, "Hero heading bounding box missing"
        closed_center_x = closed_box["x"] + closed_box["width"] / 2
        print(f"[desktop] closed hero center x = {closed_center_x:.1f} (box={closed_box})")
        assert 640 <= closed_center_x <= 800, f"Closed hero should be centered, got x={closed_center_x}"

        # Sweep cursor over sculpture for Chrome Mirror Ripple
        page.mouse.move(720, 440, steps=10)
        page.wait_for_timeout(450)
        page.screenshot(path=str(OUT_DIR / "desktop-default.png"))

        # Click Studio button -> verify GSAP transition moves headline left & opens sidebar
        studio_btn.click()
        page.wait_for_timeout(1100)

        close_studio_btn = page.get_by_role("button", name=re.compile(r"^Close Studio\b"))
        assert close_studio_btn.is_visible(), "Studio button should switch to Close Studio"
        assert sidebar.get_attribute("aria-hidden") == "false", "Sidebar should open"
        assert hero_layer.get_attribute("data-studio") == "open", "Studio mode flag should be open"

        open_box = hero_heading.bounding_box()
        assert open_box is not None, "Studio hero bounding box missing"
        print(f"[desktop] studio hero left x = {open_box['x']:.1f} (box={open_box})")
        assert open_box["x"] < 120, f"Expected hero shifted left in Studio Mode, got x={open_box['x']}"
        page.screenshot(path=str(OUT_DIR / "desktop-studio-open.png"))

        # Switch to Halftone Dither + Electric Blue and move cursor over sculpture for particle scatter
        halftone_btn = sidebar.get_by_role("button", name="Halftone Dither")
        electric_btn = sidebar.get_by_role("button", name="Electric")
        halftone_btn.click()
        electric_btn.click()
        page.mouse.move(720, 430, steps=12)
        page.wait_for_timeout(950)

        bg_var = page.evaluate(
            "() => getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim()"
        )
        print(f"[desktop] Electric Blue --color-bg = {bg_var}")
        assert bg_var.upper() == "#F1F4FC", f"Expected #F1F4FC, got {bg_var}"
        page.screenshot(path=str(OUT_DIR / "desktop-halftone-electric.png"))

        # Reset & verify Matte Noir sculptural spotlight
        reset_btn = sidebar.get_by_role("button", name="Reset to default")
        reset_btn.click()
        page.wait_for_timeout(500)
        matte_btn = sidebar.get_by_role("button", name="Matte Noir")
        matte_btn.click()
        page.mouse.move(720, 420, steps=8)
        page.wait_for_timeout(700)
        page.screenshot(path=str(OUT_DIR / "desktop-matte-noir.png"))

        # Restore Chrome & close via Escape (focus should return to Studio trigger)
        sidebar.get_by_role("button", name=re.compile(r"^Chrome\b")).click()
        page.wait_for_timeout(200)
        page.keyboard.press("Escape")
        page.wait_for_timeout(950)
        assert sidebar.get_attribute("aria-hidden") == "true", "Escape should close sidebar"
        assert studio_btn.is_visible(), "Close Studio should revert to Studio button"

        # Quick Obsidian check in Studio
        settings_btn.click()
        page.wait_for_timeout(750)
        sidebar.get_by_role("button", name="Obsidian").click()
        page.wait_for_timeout(900)
        obs_bg = page.evaluate(
            "() => getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim()"
        )
        assert obs_bg.upper() == "#0B0B0D", f"Expected #0B0B0D, got {obs_bg}"
        page.screenshot(path=str(OUT_DIR / "desktop-obsidian.png"))

        context.close()

        # ---- Mobile 390x844 ----
        mobile_ctx = browser.new_context(
            viewport={"width": 390, "height": 844},
            is_mobile=True,
            has_touch=True,
            device_scale_factor=1,
        )
        mobile_page = mobile_ctx.new_page()
        mobile_page.on("console", lambda m: record_console("mobile", m))
        mobile_page.on("pageerror", lambda e: page_errors.append(f"[mobile] {e}"))

        mobile_page.goto(BASE_URL, wait_until="domcontentloaded")
        mobile_page.wait_for_selector("canvas", timeout=15000)
        mobile_page.wait_for_timeout(1600)

        assert_locked_viewport(mobile_page, "mobile")

        pills_box = mobile_page.locator('[data-gsap="pills"]').bounding_box()
        print(f"[mobile] Bottom pills box: {pills_box}")
        assert pills_box is not None, "Bottom pills box missing"
        assert pills_box["x"] >= 0 and (pills_box["x"] + pills_box["width"]) <= 390, (
            f"Bottom pills overflow mobile viewport: {pills_box}"
        )

        mobile_page.screenshot(path=str(OUT_DIR / "mobile-default.png"))
        mobile_ctx.close()

        # ---- Reduced motion sanity check ----
        rm_ctx = browser.new_context(
            viewport={"width": 1440, "height": 900},
            reduced_motion="reduce",
        )
        rm_page = rm_ctx.new_page()
        rm_page.on("console", lambda m: record_console("reduced-motion", m))
        rm_page.goto(BASE_URL, wait_until="domcontentloaded")
        rm_page.wait_for_selector("canvas", timeout=15000)
        rm_page.wait_for_timeout(600)
        hero_opacity = rm_page.evaluate(
            "() => parseFloat(getComputedStyle(document.querySelector('[data-gsap=\"hero\"]')).opacity)"
        )
        print(f"[reduced-motion] hero opacity = {hero_opacity}")
        assert hero_opacity == 1.0, f"Reduced-motion hero should be visible immediately, got {hero_opacity}"
        rm_ctx.close()

        browser.close()

    if font_offline_notes:
        print(f"OFFLINE FONT NOTES ({len(font_offline_notes)}): external DNS blocked in sandbox")
    if console_errors:
        print("CONSOLE ERRORS:", console_errors)
    if page_errors:
        print("PAGE ERRORS:", page_errors)
    if shader_issues:
        print("SHADER ISSUES:", shader_issues)

    if console_errors or page_errors or shader_issues:
        return 1

    print("ALL PLAYWRIGHT QA CHECKS PASSED")
    print(f"Screenshots saved in: {OUT_DIR}")
    return 0


if __name__ == "__main__":
    sys.exit(run_qa())
