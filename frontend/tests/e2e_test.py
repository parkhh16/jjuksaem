"""v0.3 화면 흐름 테스트 (헤드리스 크롬, 폰 화면 크기, 실제 백엔드 연결).

준비:
    1. 백엔드 실행 (localhost:8080)       cd backend && ./gradlew bootRun
    2. 프론트 실행 (localhost:5173)       cd frontend && npm run dev
실행:
    pip install playwright pillow
    python3 frontend/tests/e2e_test.py
환경변수: CHROME=크롬 경로(없으면 Playwright 기본), BASE=프론트 주소, SHOTS=1 이면 스크린샷을 tests/out/에 저장.

칠하기는 단축 함수가 아니라 실제 포인터 드래그로 한다. 부위가 화면 어디에 보이는지만 window.jj.screenPoint로 찾는다.
"""
import os
import pathlib
import sys

from playwright.sync_api import Page, sync_playwright

BASE = os.environ.get("BASE", "http://localhost:5173")
OUT = pathlib.Path(__file__).resolve().parent / "out"
SHOTS = os.environ.get("SHOTS") == "1"


def launch(p):
    args = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
    chrome = os.environ.get("CHROME")
    return p.chromium.launch(executable_path=chrome, args=args) if chrome else p.chromium.launch(args=args)


def shot(page: Page, name: str):
    if SHOTS:
        OUT.mkdir(exist_ok=True)
        page.screenshot(path=str(OUT / f"{name}.png"))


def open_app(page: Page):
    page.goto(BASE)
    page.wait_for_function("window.jj && window.jj.zones().length > 0", timeout=90000)
    page.wait_for_timeout(500)


def paint_zone(page: Page, zone: str, side: str):
    """부위 중심 근처를 손가락으로 문지르듯 드래그한다."""
    # 카메라가 구도를 맞추며 움직이는 중일 수 있어 위치가 멈출 때까지 기다린다
    pt = None
    for _ in range(40):
        prev, pt = pt, page.evaluate(f"window.jj.screenPoint('{zone}', '{side}')")
        if prev and pt and abs(prev["x"] - pt["x"]) < 0.5 and abs(prev["y"] - pt["y"]) < 0.5:
            break
        page.wait_for_timeout(120)
    assert pt, f"{zone} 위치를 못 찾음"
    box = page.locator(".stage canvas").bounding_box()
    x, y = box["x"] + pt["x"], box["y"] + pt["y"]
    page.mouse.move(x, y - 6)
    page.mouse.down()
    for dx, dy in [(-4, 0), (4, 4), (-4, 8), (0, 2), (3, -6)]:
        page.mouse.move(x + dx, y + dy, steps=4)
    page.mouse.up()
    page.wait_for_timeout(200)


def next_step(page: Page) -> str:
    """답한 뒤 다음 확인 동작(준비 카운트다운)이 오는지, 결과가 오는지 기다린다."""
    nxt = page.get_by_text("따라 할 준비").or_(page.get_by_text("추천 스트레칭"))
    nxt.first.wait_for(timeout=15000)
    return "result" if page.get_by_text("추천 스트레칭").count() else "test"


def click(page: Page, text: str):
    page.get_by_role("button", name=text, exact=True).click()


def scenario_armpit_back(page: Page):
    """뒤로 돌려 오른쪽 겨드랑이 뒤를 칠함 → 광배근 후보 → 확인 동작에서 당김 칠하기 → 결론 광배근 → 스트레칭 타이머."""
    open_app(page)
    click(page, "뒤")
    page.wait_for_timeout(600)
    paint_zone(page, "b_armpitBack", "R")
    ratios = page.evaluate("window.jj.ratios('usual')")
    assert "b_armpitBack" in ratios, f"칠한 부위가 겨드랑이 뒤가 아님: {ratios}"
    assert page.evaluate("window.jj.side('usual')") == "R"
    shot(page, "1_paint")

    click(page, "쭉쌤, 봐 줘")
    page.get_by_text("확인 동작 1").wait_for(timeout=15000)
    page.get_by_text("따라 할 준비").wait_for()  # 3·2·1 뒤에 동작을 시작한다
    assert "광배근" in page.inner_text(".cands"), "후보에 광배근이 없음"
    page.wait_for_timeout(1500)  # 자세로 옮겨 가는 시간
    shot(page, "2_test")

    # 확인 동작(최대 2번)마다 같은 곳이 당긴다고 답한다
    for _ in range(2):
        click(page, "당기는 곳 있어")
        click(page, "뒤")
        page.wait_for_timeout(600)
        paint_zone(page, "b_armpitBack", "R")
        assert "b_armpitBack" in page.evaluate("window.jj.ratios('felt')")
        click(page, "다 칠했어")
        if next_step(page) == "result":
            break
    page.get_by_text("추천 스트레칭").wait_for(timeout=15000)
    assert "광배근" in page.inner_text(".bubble"), "결론이 광배근이 아님"
    shot(page, "3_result")

    click(page, "같이 시작하기")
    page.get_by_text("3", exact=True).wait_for()  # 3·2·1 준비 카운트다운
    page.get_by_text("동작 중", exact=False).wait_for(timeout=10000)
    page.locator(".timer").wait_for()
    t0 = int(page.inner_text(".timer"))
    page.wait_for_timeout(2300)
    t1 = int(page.inner_text(".timer"))
    assert t1 < t0, "타이머가 줄지 않음"
    assert "지금 푸는 곳" in page.inner_text(".player")
    assert page.evaluate("window.jj.highlightedCount()") > 0, "늘어나는 부위 강조가 없음"
    shot(page, "4_player")


def scenario_outer_thigh(page: Page):
    """앞에서 왼쪽 허벅지 바깥쪽을 칠함 → 확인 동작 하나는 느낌 없음, 그다음은 건너뛰기 → 결론과 추천이 나온다."""
    open_app(page)
    paint_zone(page, "f_outerThigh", "L")
    ratios = page.evaluate("window.jj.ratios('usual')")
    assert "f_outerThigh" in ratios, f"칠한 부위가 허벅지 바깥쪽이 아님: {ratios}"
    assert page.evaluate("window.jj.side('usual')") == "L"
    click(page, "쭉쌤, 봐 줘")
    page.get_by_text("확인 동작 1").wait_for(timeout=15000)
    page.get_by_text("따라 할 준비").wait_for()  # 3·2·1 뒤에 동작을 시작한다
    click(page, "아무 느낌 없어")
    if next_step(page) == "test":
        click(page, "바로 스트레칭 할래")  # 카운트다운이 끝나 답 버튼이 나올 때까지 자동으로 기다린다
    page.get_by_text("추천 스트레칭").wait_for(timeout=15000)
    assert page.locator(".card").count() >= 3


def scenario_danger(page: Page):
    """저림 표현이 있으면 추천하지 않고 진료를 안내한다."""
    open_app(page)
    paint_zone(page, "f_forearm", "R")
    page.locator(".grip").click()  # 칠하는 동안 접혀 있는 서랍을 펼친다
    page.get_by_placeholder("말로 덧붙이기").fill("팔이 저려요")
    click(page, "쭉쌤, 봐 줘")
    page.get_by_text("진료가 먼저").wait_for(timeout=15000)
    assert page.locator(".cands").count() == 0
    shot(page, "5_flagged")


def main():
    failed = []
    with sync_playwright() as p:
        browser = launch(p)
        for fn in [scenario_armpit_back, scenario_outer_thigh, scenario_danger]:
            page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2 if SHOTS else 1)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            try:
                fn(page)
                assert not errors, f"페이지 오류: {errors}"
                print(f"PASS {fn.__name__}")
            except Exception as e:  # noqa: BLE001
                failed.append(fn.__name__)
                print(f"FAIL {fn.__name__}: {e}")
                OUT.mkdir(exist_ok=True)
                page.screenshot(path=str(OUT / f"fail_{fn.__name__}.png"))
            page.close()
        browser.close()
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
