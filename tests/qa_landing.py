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
        """() => ({
            scrollW: document.documentElement.scrollWidth,
            innerW: window.innerWidth,
            scrollH: document.documentElement.scrollHeight,
            innerH: window.innerHeight,
            canvasCount: document.querySelectorAll('canvas').length,
        })"""
    )
    print(f"[{label}] viewport metrics: {metrics}")
    assert metrics["canvasCount"] == 1, f"{label}: expected 1 canvas, got {metrics['canvasCount']}"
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
            # Offline sandbox cannot resolve external Google Fonts hosts
            if "err_name_not_resolved" in lower and "fonts." in (msg.location.get("url", "").lower()):
                font_offline_notes.append(f"[{label}] {text}")
            elif "err_name_not_resolved" in lower and not msg.location.get("url", "").startswith(BASE_URL):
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

        def on_console(msg: ConsoleMessage) -> None:
            record_console("desktop", msg)

        def on_page_error(err: PlaywrightError) -> None:
            page_errors.append(f"[desktop] {err}")

        page.on("console", on_console)
        page.on("pageerror", on_page_error)

        page.goto(BASE_URL, wait_until="domcontentloaded")
        page.wait_for_selector("canvas", timeout=15000)
        page.wait_for_timeout(1600)  # let fonts, GLSL frames, and GSAP entrance settle

        assert_locked_viewport(page, "desktop")

        settings_btn = page.get_by_role("button", name="Toggle studio settings sidebar")
        sidebar = page.locator("#settings-sidebar")

        assert settings_btn.get_attribute("aria-expanded") == "false", "Sidebar should start closed"
        assert sidebar.get_attribute("aria-hidden") == "true", "Sidebar aria-hidden should start true"
        assert sidebar.get_attribute("inert") is not None, "Closed sidebar must be inert"

        # Sweep cursor in an S-curve across canvas to verify live fluid wake + head ripple
        page.mouse.move(280, 620, steps=6)
        page.wait_for_timeout(120)
        page.mouse.move(520, 460, steps=10)
        page.wait_for_timeout(120)
        page.mouse.move(940, 580, steps=12)
        page.wait_for_timeout(120)
        page.mouse.move(720, 560, steps=8)
        page.wait_for_timeout(450)
        page.screenshot(path=str(OUT_DIR / "desktop-default.png"))

        # Open sidebar via bottom pills Settings button
        settings_btn.click()
        page.wait_for_timeout(550)
        assert settings_btn.get_attribute("aria-expanded") == "true", "Sidebar should open"
        assert sidebar.get_attribute("aria-hidden") == "false", "Sidebar aria-hidden should be false"
        assert sidebar.get_attribute("inert") is None, "Open sidebar must not be inert"
        focus_inside = page.evaluate(
            "() => Boolean(document.getElementById('settings-sidebar')?.contains(document.activeElement))"
        )
        assert focus_inside, "Opening sidebar should move focus inside panel"
        page.screenshot(path=str(OUT_DIR / "desktop-sidebar-open.png"))

        # Select Halftone Dither + Electric Blue and sweep pointer to showcase live blue fluid wake
        halftone_btn = sidebar.get_by_role("button", name="Halftone Dither")
        electric_btn = sidebar.get_by_role("button", name="Electric")
        halftone_btn.click()
        electric_btn.click()
        page.mouse.move(220, 580, steps=6)
        page.mouse.move(500, 420, steps=10)
        page.mouse.move(860, 560, steps=10)
        page.wait_for_timeout(900)

        assert halftone_btn.get_attribute("aria-pressed") == "true", "Halftone Dither should be active"
        assert electric_btn.get_attribute("aria-pressed") == "true", "Electric preset should be active"

        bg_var = page.evaluate(
            "() => getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim()"
        )
        print(f"[desktop] Electric Blue --color-bg = {bg_var}")
        assert bg_var.upper() == "#F1F4FC", f"Expected #F1F4FC, got {bg_var}"
        page.screenshot(path=str(OUT_DIR / "desktop-halftone-electric.png"))

        # Quick check Obsidian Dark contrast adaptation
        obsidian_btn = sidebar.get_by_role("button", name="Obsidian")
        obsidian_btn.click()
        page.wait_for_timeout(800)
        obs_bg = page.evaluate(
            "() => getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim()"
        )
        obs_ink = page.evaluate(
            "() => getComputedStyle(document.documentElement).getPropertyValue('--color-ink').trim()"
        )
        print(f"[desktop] Obsidian --color-bg = {obs_bg}, --color-ink = {obs_ink}")
        assert obs_bg.upper() == "#0B0B0D", f"Expected #0B0B0D, got {obs_bg}"
        assert obs_ink.upper() == "#F4F3EF", f"Expected #F4F3EF, got {obs_ink}"
        page.screenshot(path=str(OUT_DIR / "desktop-obsidian.png"))

        # Reset to default
        reset_btn = sidebar.get_by_role("button", name="Reset to default")
        reset_btn.click()
        page.wait_for_timeout(700)

        reset_bg = page.evaluate(
            "() => getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim()"
        )
        chrome_btn = sidebar.get_by_role("button", name=re.compile(r"^Chrome\b"))
        assert reset_bg.upper() == "#F5F4F0", f"Reset expected #F5F4F0, got {reset_bg}"
        assert chrome_btn.get_attribute("aria-pressed") == "true", "Reset should restore Chrome"

        # Capture Matte Noir classical bust detail check before closing
        matte_btn = sidebar.get_by_role("button", name="Matte Noir")
        matte_btn.click()
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT_DIR / "desktop-matte-noir.png"))

        # Restore Chrome default cleanly
        chrome_btn.click()
        page.wait_for_timeout(300)

        # Close sidebar with Escape key and verify focus returns to trigger
        page.keyboard.press("Escape")
        page.wait_for_timeout(500)
        assert sidebar.get_attribute("aria-hidden") == "true", "Escape should close sidebar"
        returned_label = page.evaluate(
            "() => document.activeElement?.getAttribute('aria-label') || ''"
        )
        assert returned_label == "Toggle studio settings sidebar", (
            f"Escape should return focus to Settings trigger, got '{returned_label}'"
        )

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
        mobile_page.on(
            "pageerror",
            lambda e: page_errors.append(f"[mobile] {e}"),
        )

        mobile_page.goto(BASE_URL, wait_until="domcontentloaded")
        mobile_page.wait_for_selector("canvas", timeout=15000)
        mobile_page.wait_for_timeout(1500)

        assert_locked_viewport(mobile_page, "mobile")

        pills_box = mobile_page.locator('[data-gsap="pills"]').bounding_box()
        print(f"[mobile] Bottom pills box: {pills_box}")
        assert pills_box is not None, "Bottom pills box missing"
        assert pills_box["x"] >= 0 and (pills_box["x"] + pills_box["width"]) <= 390, (
            f"Bottom pills overflow mobile viewport: {pills_box}"
        )

        mobile_page.screenshot(path=str(OUT_DIR / "mobile-default.png"))

        mobile_settings = mobile_page.get_by_role("button", name="Toggle studio settings sidebar")
        mobile_settings.click()
        mobile_page.wait_for_timeout(600)
        assert mobile_page.locator("#settings-sidebar").get_attribute("aria-hidden") == "false"
        mobile_page.screenshot(path=str(OUT_DIR / "mobile-sidebar-open.png"))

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
        rm_page.wait_for_timeout(500)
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
