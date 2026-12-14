"""프로토타입 화면 흐름 테스트 (헤드리스 크롬, 폰 화면 크기).

실행:
    pip install playwright
    python3 prototype/tests/e2e_test.py
크롬 경로가 다르면 CHROME 환경변수로 지정한다. 지정하지 않으면 Playwright 기본 크로미움을 쓴다.
스크린샷은 prototype/tests/out/ 에 저장된다.
"""
import os
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = (ROOT / "index.html").as_uri()
OUT = pathlib.Path(__file__).resolve().parent / "out"
OUT.mkdir(exist_ok=True)

TO_SCREEN = """([x,y])=>{const s=document.getElementById('char');const p=s.createSVGPoint();
p.x=x;p.y=y;const r=p.matrixTransform(s.getScreenCTM());return [r.x,r.y]}"""


def launch(p):
    chrome = os.environ.get("CHROME")
    if chrome:
        return p.chromium.launch(executable_path=chrome)
    return p.chromium.launch()


def drag(page, points):
    sv = lambda x, y: page.evaluate(TO_SCREEN, [x, y])
    page.mouse.move(*sv(*points[0]))
    page.mouse.down()
    for q in points[1:]:
        page.mouse.move(*sv(*q), steps=8)
    page.mouse.up()


def scenario_keyword(page):
    """말로 입력: 겨드랑이 뒤 → 후보 근육에 광배근이 1위."""
    page.click('button:has-text("오른쪽 겨드랑이 뒤가 땡겨")')
    page.wait_for_timeout(1200)
    page.click('button:has-text("맞아")')
    page.wait_for_timeout(900)
    page.click(".scale:not(.done) button:nth-child(5)")  # 4점
    page.wait_for_timeout(2400)
    log = page.inner_text("#log")
    assert "광배근" in log, "광배근이 후보에 없음"
    page.screenshot(path=str(OUT / "keyword.png"))


def scenario_side_paint_and_skip(page):
    """옆모습 칠하기 → 바로 스트레칭 → 플레이어 구령."""
    page.click("#rotR")
    page.wait_for_timeout(500)
    assert page.eval_on_selector("#char", "e=>e.dataset.view") == "right"
    drag(page, [(100, 180), (101, 195), (101, 210), (100, 226)])
    page.wait_for_timeout(700)
    page.click('button:has-text("다 칠했어")')
    page.wait_for_timeout(900)
    page.click(".scale:not(.done) button:nth-child(6)")  # 5점
    page.wait_for_timeout(2400)
    page.click('button:has-text("바로 스트레칭 할래")')
    page.wait_for_timeout(1500)
    log = page.inner_text("#log")
    assert "장경인대" in log, "허벅지 바깥쪽 칠하기 결과가 예상과 다름"
    page.click('button:has-text("같이 시작하기")')
    page.wait_for_timeout(5500)
    assert page.inner_text("#pcue"), "구령이 비어 있음"
    assert "지금 푸는 곳" in page.inner_text("#ptgt")
    page.screenshot(path=str(OUT / "player.png"))


def main():
    errors = []
    with sync_playwright() as p:
        browser = launch(p)
        for name, fn in [("keyword", scenario_keyword), ("side_paint_and_skip", scenario_side_paint_and_skip)]:
            page = browser.new_page(viewport={"width": 390, "height": 844})
            page.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
            page.goto(PAGE)
            page.wait_for_timeout(1000)
            try:
                fn(page)
                print(f"PASS {name}")
            except AssertionError as e:
                errors.append(f"{name}: {e}")
                print(f"FAIL {name}: {e}")
            page.close()
        browser.close()
    if errors:
        print("\n".join(errors))
        sys.exit(1)


if __name__ == "__main__":
    main()
