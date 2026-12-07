## 69. 2026-12-07 — 수면 105분 오해 수정 및 시각 입력 24시간제 고정

### 실사용 문제 / 실제 DB 원본 확인
- 수면 탭 화면에서 12/7 입실 19:50, 잠듦 20:35가 보이는데 위 수면 점수 근거에는 입실 후 잠들기 105분이 표시되어 사용자가 산식 오류로 인식.
- **운영 SLEEP_LOG 읽기 전용 확인:** 2026-12-06 행 68의 C(입실)=`19:55`, D(실제 입면)=`21:40` → **105분**. 2026-12-07 행 69의 C=`19:50`, D=`20:35` → **45분**. 실제 원본 기록을 바꾸지 않고 원인을 확정.
- 원인은 점수 `getSleepQuality(dateKey)`가 **D-1 저녁 입면·입실 + D 아침 기상 + D 낮잠**을 D일의 수면으로 평가하나, 점수 항목에 어떤 날짜의 입실·입면이 사용됐는지 명시하지 않았기 때문. 12/7 점수는 12/6 밤 105분을 반영하고, 12/7 밤 45분은 12/8 점수의 입면 지표가 됨.

### 프런트 변경
- `index.html`: 공통 `sleepOnsetLatency(bedTime,asleepTime)`로 입면 간격을 한 곳에서 계산. 18시 이후 입실과 다음날 06시 전 입면 시 자정 통과를 지원, 음수/180분 초과 등 부적절한 간격은 평가 제외. `sleepDayLabel`로 수면 점수 D-1 밤 날짜를 명시.
- `getSleepQuality`의 입면 점수 분해 항목을 `입실 후 잠들기 · 12/6 밤` 및 `19:55 → 21:40 · 105분`처럼 표시. 점수 산식/가중치/기상일 규칙은 그대로 유지.
- `drawSleepHeatDetail`: 선택일 점수의 기준 날짜 안내를 노출하고 **선택일 그날 밤**의 입실·입면이 있으면 별도 카드 `12/7 오늘 밤 입실→잠듦 19:50 → 20:35 · 45분`과 `12/8 수면 점수에서 반영`을 노출. 선택일의 오늘 밤 기록을 전날 밤 점수와 섞어 계산하지 않음. 월별 수면 리포트의 입면 평균도 '평가일 전날 밤 기준' 표기로 구분. `design.css`에는 이 안내 카드만 추가.
- `time-picker-ui.js`: 시간 시 입력 표시를 **12시간제로 재해석하는 동작 제거**. `parseClock`는 `hour=00..23` 반환, `composeClock`도 24시간 숫자를 그대로 인코딩. 시 입력창은 `min=0,max=23` 범위이고 19 입력 시 19 유지, 23→23, 00→00. 오전/오후 버튼은 시간을 `hour%12 + (PM?12:0)`로 직접 전환하는 보조 단축키이며 항상 24시간 숫자를 표시. +/- 1시간은 00↔23에서 순환하고 분 +/-·가속·DB 설정은 그대로 유지. 기존 `HH:mm`, `YYYY-MM-DDTHH:mm` DB 값의 표현/전송은 불변. 같은 시간 편집 내역을 서버에 새로 저장하는 자동 데이터 마이그레이션 없음.

### 테스트 및 배포
- 신규 `tests/sleep-onset-date.test.js`: 실제 12/6(105분)·12/7(45분) 수치로 `getSleepQuality(12/7).latency=105`, `getSleepQuality(12/8).latency=45`, 점수 항목에 입력일/원본 시각 포함, 그날 밤 별도 표시; 23:50→00:20=30분도 검증. `.github/workflows/pages.yml` 필수 테스트 추가.
- `tests/time-picker-ui.test.js`: 실제 `19:50`을 팝업에서 입력/재조회/직접 수정해도 `19`로 유지, 19→20 +/- 및 23→00 자정, 오전/오후 버튼의 24시간 표시 검증. 시 00/12/23 roundtrip, 질병 처방 시각과 수면 시각 포맷 유지.
- `tests/sleep-context.test.js`: 새 공통 입면 계산 헬퍼를 기존 점수 함수 단독 실행 VM 모의 환경에도 포함.
- `tests/history-export-ui.test.js`: 과거 고정 `2026-11` export 기간 테스트가 실제 날짜 12월로 넘어가자 실패하던 문제를 해결, **테스트에만** 2026-11-21 고정 시계를 사용; 서비스의 내보내기 기간 제한/실제 서버 코드 변경 없음.
- `index.html` 캐시 `time-picker-ui.js?v=20261207-24h-v1`, `design.css?v=20261207-sleep-date-v1`; 페이지 배포와 공개 정적 파일 smoke 테스트에서 변경 반영을 확인할 것.
- **운영 기록 보존:** SLEEP_LOG, APP_SETTINGS, Apps Script API/배포, 기타 탭의 개인 기록은 이번 수정에서 변경·초기화하지 않음. 실제 모바일 조작 실측을 하지 않은 경우 '실기기 확인'이라고 보고하지 말 것.

---

## 68. 2026-11-23 — 공통 시각 입력 UX 및 분 증가폭 공유 DB 저장

### 사용자 요구
- 시각 입력칸을 탭하면 현재 노출된 시·분 2자리 전체 선택. 숫자 입력 즉시 덮어쓰기.
- 시간에 23 입력하면 11 PM, 00 입력하면 12 AM 자동 변환. 시 +/- 는 1시간 증감. 분 +/-는 기본 5분, 59를 넘어도 00에서 계속 순환하고 음수는 59로 되돌아감.
- +/- 버튼을 누르고 있으면 반복 동작하며 지속할수록 속도 증가. 설정 탭에서 분 단위를 바꾸며, **추가 요청으로 설정은 기기 저장이 아닌 공용 Google Sheets 기록 DB에 저장해야 함.**

### 클라이언트 구현
- `time-picker-ui.js`: `input[type=text][maxlength=2]`의 `focus`/`click`/`pointerup`에서 `select()`·`setSelectionRange(0,value.length)`로 전체 선택. `interpretHour`는 00→12 AM, 13~23→1~11 PM 변환, 01~12는 선택한 오전·오후 유지. 분 단위는 `getMinuteStep()`의 1·2·3·5·10·15·20·30 분 중 하나로 증감하고 모듈러 60으로 처리, 시는 24시간에서 1시간 증감해 AM/PM을 자연스럽게 전환. pointerdown 360ms 후 자동 반복, 1.2초부터 80ms, 2.8초부터 45ms로 점점 가속. pointerup/cancel/leave/blur 시 중단. 길게 누르기 직후 모바일 지연 합성 click이 중복으로 1회 더 증가하지 않도록 마지막 연속 조작의 클릭을 억제한다. 실제 원본 input의 `YYYY-MM-DDTHH:mm` / `HH:mm`, 기존 form-draft-guard, 기존 서버 기록은 변경 없음.
- `time-picker-ui.css`: 길게 누를 때 터치 콜아웃·텍스트 선택 방지, 입력값 선택 강조 및 설정 탭 2열 반응형. `index.html`의 새 `시간 입력 버튼 단위` 설정 카드와 `timeMinuteStepSettings` 선택. 서버 확인 전엔 선택 변경 불가능하고, 서버 조회·저장 중·재조회 검증 상태를 구체적으로 표시.
- `time-picker-ui.js`에서는 기기 `localStorage` 선호 저장을 **완전히 사용하지 않음**. 메모리 기본값 5분만 유지하다 실제 서버 읽기/저장 후 재조회가 확인된 값으로 교체. 다른 브라우저에서 설정을 바꾸면 재연결/탭 재조회/앱 복귀 시 공유값 갱신. 기기별 마지막으로 열었던 탭은 별개로 로컬 유지.
- 공용 시간 설정값 로딩·저장 중복요청 보호, 연결 오류 15초 백오프, 동시 수정으로 CAS 충돌이 발생하면 다시 서버 조회, 저장 ACK만으로 사용자 설정 저장 완료라고 표현하지 않고 `getTimePickerSettings()` readback 검증 후 확정.

### 서버 API · 보안
- Google Sheets 기존 `APP_SETTINGS` 행 `key="timePickerMinuteStep", value="5", updated_at=<revision>`을 공용 기록 DB로 사용. 최초 GET에는 행을 만들지 않고 서버 기본 5분과 revision 빈 문자열을 반환. 신규 선택 저장에서만 `APP_SETTINGS`의 기존 `birthDate` 행 및 타 기록은 건드리지 않고 새 행을 삽입.
- `apps-script/Code.gs`: `getTimePickerSettings` / `saveTimePickerSettings` 구현; 지원 단위 `[1,2,3,5,10,15,20,30]`. 원래의 script LockService에서 기존 revision과 expectedRevision을 검증, 늦은 기기의 저장은 conflict로 거절. `bridge-client.js`와 GAS 안에서 생성하는 bridge `ALLOWED`에 두 메서드 추가.
- **오프라인:** 서버 연결이 끊긴 상태에서는 설정 변경을 승인하거나 기기 설정으로 대체 저장하지 않으며, 기존 마지막 서버 확인값과 오류 상태를 유지한다.
- **운영 제약:** GitHub `main`은 Pages만 자동 배포하므로 Apps Script의 최신 `Code.gs`는 연결된 운영 `/exec` 배포에 자동 반영되지 않음. 기존 배포를 **새 버전**으로 수동 갱신해야 DB 설정을 저장할 수 있음. 구 API를 만나면 설정을 몰래 localStorage에 저장하지 않고 서버 연결/기능 미배포 상태를 표시함.

### CI 확인
- 2026-11-23 전체 자동 회귀 테스트, Pages 게시 및 공개 리소스 스모크 테스트: run `45135407456`, commit `a780df93049af0d9f814085335cf3fdb72ec7848`, `conclusion=success`. 단, Apps Script 운영 `/exec`에 새 API가 배포되었다는 뜻은 아니다. 이후 문서-only 커밋의 run 성공 여부는 별도 확인.

### 회귀 테스트 및 파일
- `tests/time-picker-ui.test.js`: 입력 focus/터치 전체 선택, 23/00/18 자동 오전오후 전환, 24시 무효, 시 경계 전환, 분 +5 순환 및 설정 +10, 지속 누르기 가속과 해제 후 정지, 기존 약·수면 시각 형식.
- `tests/time-picker-settings-api.test.js`: 빈 서버에서 기본값과 쓰기 없는 GET, DB 최초 행 생성, 기존 birthDate 보존, 서버 조회 동일성, 같은 버전 재저장 무변경, 다른 기기의 오래된 revision 충돌 및 지원 범위 밖 값 거부. `.github/workflows/pages.yml` 배포 전 둘 다 필수 테스트로 포함.
- 변경 파일: `time-picker-ui.js`, `time-picker-ui.css`, `index.html`, `bridge-client.js`, `apps-script/Code.gs`, `tests/time-picker-ui.test.js`, `tests/time-picker-settings-api.test.js`, `.github/workflows/pages.yml`, `README.md`, `YUHA_CARE_HANDOFF.md`. `index.html` 자산 버전 `time-picker-ui.js?v=20261123-shared-stepper-v2`, `time-picker-ui.css?v=20261123-stepper-v1`, `bridge-client.js?v=20261123-shared-time-v1`. 개인 기록/스프레드시트 데이터는 자동으로 수정하지 않음.

---
## 67. 2026-11-21 — 수면·질병 시각 선택 UI 컴팩트 개선

### 사용자 이슈
- 수면 '침대 입실' 모달의 오전·오후 시각 컨트롤이 너무 높음.
- 숫자(시·분)를 탭하면 OS 네이티브 select 전체 화면 목록이 열려 가림. 질병 시간 입력의 동일 컨트롤도 영향 있음.

### 구현 및 이유
- `time-picker-ui.js`: `<select>`를 더 이상 생성하지 않음. `input[type=text][inputmode=numeric][maxlength=2]`를 중앙에 둔 컴팩트 ± 스테퍼로 교체. `input/change` 시 원본 hidden `datetime-local`/`time` 값을 검증해서 갱신. 시 1~12, 분 0~59; wrap-around 지원. 유효하지 않은 키 입력은 잘못된 시간을 저장하지 않도록 original field를 비움. `two()`에서 빈 문자열을 0으로 판정하던 Number('') 문제 수정. 이벤트 핸들러는 commit 함수 초기화 후 실행되도록 화살표 래퍼 사용.
- `time-picker-ui.css`: 선택된 오전/오후의 `✓ 선택됨` 배지와 짙은 선택 배경은 유지하되 높이 37px, 입력 스테퍼 높이 40px. 시간 모달 내부 패딩·버튼 간격 축소. 질병 복용 시각은 전체 너비 확보.
- `index.html`: 캐시 주소 `time-picker-ui.js/css?v=20261121-compact-v2`로 변경.
- `tests/time-picker-ui.test.js`: native `SELECT`가 생성되지 않음을 확인하고, 직접 시/분 입력·± wrap-around·잘못된 분의 저장 방지·수면/질병 입력 포맷 보존을 검증.
- 추가 Apps Script 배포/Google Sheets 셀 수정은 없음.

### 향후 규칙
- 시·분 native `select`를 다시 넣지 말 것. 모바일 전체 화면 목록 문제 재발.
- 시각 표시가 작아져도 현재 선택된 오전/오후는 반드시 색상뿐 아니라 텍스트·`aria-pressed`로 확인 가능해야 함.
- `get(form,"at")`가 인식하는 original field `name`과 24시간 문자열 형식은 바꾸지 말 것.
- 기존 컨트롤 편집 중에는 server callback에서 DOM rerender를 하지 말 것.

---

## 66. 2026-11-21 — 오전/오후 선택 명확화

### 사용자 피드백
- 질병/수면 시간 선택 시 기본 모바일 브라우저의 오전·오후 하이라이트가 불분명해 어떤 쪽이 선택되었는지 알기 어려움. 선택 상태를 색상뿐 아니라 텍스트와 구조로 확실하게 구분할 필요.

### 구현
- `time-picker-ui.js`: `parseClock`, `composeClock`, `enhance`, `sync`, `refresh`. 기존 네이티브 입력은 숨기되 동일 name/value를 유지하고 새로운 날짜/AM·PM/시/분 UI가 해당 필드의 `value`를 갱신함. `12 AM`=00시, `12 PM`=12시. 기본값이 없는 선택형 날짜/시간은 누르기 전 빈 값을 유지.
- `time-picker-ui.css`: 오전·오후 중 활성 버튼에 짙은 초록 배경, 굵은 테두리, `✓ 선택됨` 표시. 상태 텍스트에서 최종 시각을 반복 확인. 360px 전후 작은 화면에 맞춰 크기와 패딩 조정.
- `illness-care.js`: 전체 UI 재렌더 후 새 시각 컨트롤을 삽입, FormGuard 복원 이후 재동기화. `dose-time-now` 버튼의 시간 문자열을 변경할 때 시각 선택 화면도 갱신.
- `index.html`: sleep modal의 `sleepModalInput`을 생성/갱신할 때 새 컨트롤을 준비하고 동기화. 전용 JS/CSS 로딩, 질병 UI cache-bust.
- `form-draft-guard.js`: `data-yuha-editable` 버튼을 편집 중 상태로 간주해 오전·오후 선택 중 비동기 재조회가 폼을 파괴하지 않음.
- `.github/workflows/pages.yml`: 새 JS/CSS 자산 배포, JS 구문검사, `tests/time-picker-ui.test.js` 실행, HTML 링크 확인.
- `tests/sleep-time-link.test.js`: 새 UI가 수면 모달 추천 시각과 동기화되는지 검증.

### 호환 주의사항
- 백엔드는 이전과 같은 `YYYY-MM-DDTHH:mm`, `HH:mm` 값을 받음. 날짜/시각을 다시 입력할 때 통제 UI와 숨겨진 native field가 반드시 동기화되어야 함. 화면 전체 렌더 또는 `지금` 버튼 추가 시 `enhance()` / `sync()` 호출 누락 방지. 사용자의 체온·약 용량 등 미저장 입력 보존 규칙 유지.

---

## 65. 2026-11-19 — 체크리스트 단독 입력 중 버전 차이 오경고 및 자동 병합

### 문제
- 사용자: 아내 혼자 육아 체크리스트 체크 진행 중인데 `다른 기기와 체크리스트 내용이 다릅니다` 팝업 발생.
- 근본 원인: `index.html`의 `loadFromServer`가 `incomingAt!==serverUpdatedAt`이면 곧바로 서로 다른 사용자 편집으로 표시하고 사용자에게 한쪽 원본 선택을 강요. 이전 `saveAppData` 요청이 서버에서 반영되고 ACK를 기다리는 동안 `getAppData` 결과가 먼저 도착해도 같은 일이 발생. 구버전 기기 저장본에는 검증된 공통 서버 기준 데이터가 없어 단순 revision 비교만 가능했음.

### 수정
1. `checklist-reconcile.js` 신규. 구조별 ID를 통한 3자 병합. 완전히 다른 항목은 같이 보존, 동일 `checked` 필드는 per-item 터치 시각과 서버 revision ISO 시각으로 최신 선택. 원본 없는 구 캐시는 로컬·서버 스냅샷 백업 후 체크 완료 이력을 최대한 보존하는 초기 병합. 단순 오브젝트 키 순서 변경은 내용 충돌로 판단하지 않음.
2. `index.html`: `checklistServerBaseline`과 `checklistCheckedEditTimes`를 로컬 캐시에 영속 저장. 체크박스와 텍스트 영역 체크 토글에 `markChecklistCheckedEdit(item.id)` 추가. 서버 저장 성공 후 읽어 검증한 snapshot을 공통 기준으로 갱신, 확인된 과거 항목별 시각만 정리. 쓰기 도중 서버 재조회는 보류하고 끝난 뒤 적용. 저장 충돌은 다른 사용자라고 단정하지 않고 최신본 재조정/재전송. 자동 병합 전 기존 `archiveChecklistDifference()`로 양쪽 JSON 백업.
3. `apps-script/Code.gs`의 기존 revision CAS와 서버 쓰기 잠금 유지. 서버에서 어떤 체크 항목도 강제 변경하지 않음.
4. `.github/workflows/pages.yml`에 새 헬퍼 배포·구문 검사·`tests/checklist-reconcile.test.js` 추가.

### 회귀 검증
- 1인 체크 진행 중 이전 저장과 읽기 경합
- 두 기기에서 다른 체크 항목을 수정하면 모두 보존
- 동일 체크박스 최종 체크/해제 시각
- 이전 캐시의 공통 서버 baseline 부재
- 서버 revision 변경만으로 '다른 기기' 확인창 띄우지 않음
- 기존 양쪽 원본 안전 백업
- 실제 JS 함수 `loadFromServer`, `saveNow`의 서버 응답 모의 테스트에서 최종 두 기기 일치 확인
- 배포 후 실제 휴대폰에서 리로드·체크 저장 상태 확인 필요(운영 단말 원격 디버깅 미실시)

### 작업 규칙
- 서버 revision의 차이를 편집자 식별 근거로 사용하지 말 것.
- 사용자 입력 도중에는 백그라운드 재렌더로 체크 화면이나 시간 선택기를 교체하지 말 것.
- 원본을 보존하지 않은 자동 덮어쓰기, `CHECKLIST_DB` 직접 재작성, 체크리스트 초기화 금지.
- 서버 저장 ACK만으로 완료 표시하지 말고 재조회까지 검증할 것.

---

## 64. 2026-11-18 — 질병 약·체온 및 모든 탭의 입력창 보존

### 재현 및 근본 원인
- 약 선택 후 복약 시각, 체온 입력 후 측정 시각을 고르는 중 서버 조회/저장 완료 시, `illness-care.js`의 `connect()`/`pushPending()`이 `render()` 호출.
- `render()`에서 `root.innerHTML` 전체 교체, 입력창·선택값·날짜/시각 피커가 파괴됨.
- 상위 `index.html`의 공용 체크리스트 원격 응답도 전체 탭 렌더를 호출할 수 있었고, 수면·아내 회복의 자체 동기화에서도 동일한 패턴이 존재.
- 모바일 iOS에서는 native datetime picker 실행 중 focus가 일시적으로 이동할 수 있으므로 단순 `document.activeElement` 확인만으로는 불충분.

### 핵심 구조 변경
- 신규 `form-draft-guard.js`: 전 탭의 편집 세션을 마킹하고 API `bind`/`isEditing`/`finish`/`capture`/`restore` 제공. `#main`의 DOM 컨트롤 값과 펼친 details, 포커스·커서 위치를 메모리에서 안전하게 복구. 다른 탭으로 전환하면 이전 탭 편집 세션 해제. 입력 시각/약 선택 및 체온 값은 사용자 저장 전 서버 데이터로 취급하지 않음.
- `illness-care.js`: 백그라운드 서버 완료 시 `render({background:true})`, 편집 중에는 `innerHTML` 갱신 생략. 의도된 일반 렌더는 이전 편집 상태를 유지(다른 질병에서는 재사용하지 않음).
- `mental.js`: 서버 월조회·충돌·확인 단계는 background 렌더, 메모 등 입력 중 DOM 유지. 편집한 메모를 기기에 저장한 뒤 잠금 해제, 날짜 이동 시 임시 입력은 해당 날짜에만 복원.
- `index.html`: 외부 서버 체크리스트 로드/충돌 처리 시 background 렌더. 수면 조회·저장 검증 시 background 렌더. 수면 관찰을 사용자가 수정하면 저장하고 편집 DOM은 보존하며 UI 요약만 변경. 수면 특별 상황 체크박스 상호배타 규칙은 rerender 없이 즉시 DOM에 반영. 일상 체크리스트 자동저장 후 guard 갱신.
- `.github/workflows/pages.yml`: 신규 JS를 `public-site`에 포함하고 검사/회귀 테스트 실행.
- `tests/form-draft-guard.test.js`: iOS picker 포커스 해제 상황, 약·체온 임시값 보존, 저장 후 해제, 전 탭 동작, 서버 응답 렌더링 방어 확인.
- 테스트 호환 업데이트 `tests/sleep-monthly.test.js`, `tests/sleep-quality-order.test.js`, `tests/history-export-ui.test.js` (배경 렌더 옵션 추가된 메서드 서명).

### 유지할 규칙
1. `#main.innerHTML` 전체 교체는 사용자의 활성 입력 도중, 특히 서버 응답 콜백에서 절대 호출하지 말 것. 모든 비동기 callback에서 `render({background:true})` 또는 부분 DOM 업데이트 사용.
2. 실제 저장은 기존 서버 ACK 이후 재조회 검증 유지, 입력 폼 스냅샷으로 서버 기록을 덮어쓰지 말 것.
3. 다른 날짜/질병/탭으로 이동 시 이전 폼 임시값을 다음 레코드에 복원하지 말 것.
4. iOS 시각 선택기 포커스·블러 상태가 일시적으로 불안정한 환경을 계속 회귀 테스트할 것.

---

## 63. 2026-11-18 — 실사용 휴대폰의 영구 동기화 충돌 자동복구

### 재현된 문제
- 아내 휴대폰 화면에 `서버와 기기에 다른 기록 1건`, `대기 1건 · 충돌 1건`이 표시됨.
- 원인: 이전 `mergePendingOnRemote`는 기기에 검증 baseline이 없으면 false로 종료. `setConflict`에 의해 저장된 플래그가 `pushPending`에서 매번 차단되어 영구 데드락. 양쪽 기존 원본을 보호한다는 이유로 자동 재조정이 실행되지 못했음.
- 더구나 이전 `deletedAt` 복약 묶음이 서버와 휴대폰에 계속 남아 재업로드될 수 있었음.

### 반영 코드
- `illness-care.js`: `mergeLegacyPending` 구현. baseline이 없는 이전 휴대폰은 ID별로 서로 다른 체온 측정·진료·복용 이벤트를 합치고, 같은 ID의 중복 값은 최신 서버 원본 우선(새 클라이언트의 변경 시각이 있으면 더 늦은 값을 적용). 삭제된 기존 처방이 되살아나지 않도록 서버에 없는 과거 그룹은 차단.
- `mergePendingOnRemote`: baseline이 있으면 3-way 최신 수정 시각 병합; 없으면 legacy 병합. 원본 스냅샷 기록 후 서버 revision으로 pending 재설정. 완전히 동일해졌으면 큐 자체 제거. 충돌 플래그 자동 제거.
- `absorbServer`: 이전 충돌 플래그가 있더라도 서버 revision이 expectedRevision과 같으면 플래그를 제거해 안전한 저장을 실행. 오래된 검증되지 않은 로컬 복사본은 별도 경로로 병합, 다른 기기에서 확인된 최근 수정은 서버가 우선. `deletedAt` 그룹은 `queueArchivedCleanup`이 정리하여 서버에 제거 저장.
- `index.html` 캐시 갱신 `20261118-legacy-conflict-recovery-v4`. 관련 정적 테스트 캐시 검사도 갱신.

### 실제 데이터 변경 / 검증
- 공유 Google Sheets `ILLNESS_LOG!B2:C2`, 2026-11-18: 삭제 표시가 남은 구형 처방 그룹 3개(복용 이벤트 0건)를 `findReplace`로 정확히 제거하고 revision 갱신. 동일 시트 재조회에서 신규 처방 그룹 3개·체온 18건·진료 1건·이전 개별 처방 1건이 남아 있음을 확인함. 데이터 손실 방지를 위해 현재 활성 그룹은 그대로 둠.
- `tests/shared-cross-device.test.js`는 persisted pending/conflict 1건과 baseline 부재를 재현하여 자동 해제, 서버 영속 저장, 재조회 승인, 두 기기의 바이트 단위 동일 episode 및 대기 0건/충돌 0건을 검증.
- **주의:** 실제 아내·남편 휴대폰은 원격 디버깅할 수 없으므로 코드/CI/공유 시트만 검증 완료이며, 휴대폰 UI는 각 기기에서 새로고침 후 서버 재조회 상태를 최종 확인해야 함. 앱 데이터나 로컬 캐시를 삭제하도록 지시하지 말 것.

---

## 62. 2026-11-18 — 부부 기기 최신 입력 우선 LWW 및 JSON 분석 첫 클릭 안정화

### 문제
- 서로 다른 기기에서 같은 질병 항목을 바꿀 때 기존 3-way merge가 상충 scalar 값을 수동 충돌로 묶거나, 기준 서버 스냅샷이 없는 미수정 기기의 오래된 캐시를 계속 표시함.
- 처방 JSON 분석 클릭 직후 서버 연결 응답으로 재렌더되거나 DOM 프리뷰 슬롯 갱신이 누락되어 사용자는 한번에 결과를 못 봄. JSON 파싱 실패 시 원문이 사라져 재입력 필요.

### 변경
- `illness-care.js`: `changedFields()`를 통해 개별 로컬 수정 필드 경로별 ISO 시각을 `pending.editedFields`에 보관하고 `pending.editedAt`도 저장. `mergeEpisodeSafe(base,local,remote,job)`는 비중첩 변경을 합치고, 충돌 값은 로컬 입력 시각과 원격 승인 revision ISO 시각을 비교하여 **늦은 저장** 기준 LWW. 동일 시각/파싱 불가 시 서버 우선. 서버 삭제된 `medicationGroups`는 복원하지 않음.
- 클라우드에 검증된 revision이 존재하고 해당 기기에 전송 대기가 없는 캐시는 서버 원본 채택 전에 백업 스냅샷 작성. 기존 미전송 데이터는 충돌 보호·재시도 큐에 유지.
- `prescription-json` submit에서 `render()`를 동기 호출하고 미리보기 영역에 스크롤. `prescriptionDraft` 및 `prescriptionError`로 실패·재조회·재렌더 중 textarea와 미리보기 유지.
- `index.html` 캐시 버전 `20261118-last-write-wins-v3`. `tests/history-export-ui.test.js`의 캐시 검증도 함께 갱신.
- 테스트: 최신 필드 선택 양방향, 독립 체온 병합, 묶음 삭제 재생성 방지, 오래된 캐시 서버 수렴, JSON 즉시 미리보기. `tests/shared-cross-device.test.js`에는 남편/아내 동시 편집 후 서버 최신 원본을 서로 재조회했을 때 정확히 동일한 결과를 갖는 통합 회귀 시나리오 추가.

### 제한/운영 확인
- 이 클라이언트 LWW는 서버 revision 생성 시각과 로컬 기기 입력 시각을 사용하므로 오프라인 입력 시각과 지연된 서버 업로드 시간의 차이 또는 기기 시계 오차가 크면 실제 사용자의 마지막 입력 순서와 다를 수 있음. 서버 재조회 검증이 최종 동기화 완료 조건.
- 운영 기기의 `서버 저장 대기`, `원본 충돌`, API v4 미배포 상태가 남아 있으면 실제 기기 간 일치 완료로 보고하지 말 것. 기존 아내/남편의 미전송 내역을 지우거나 캐시를 삭제하지 말 것.
- GitHub Pages Actions 배포 성공 로그 및 각 기기의 현재 데이터/서버 상태를 구분해 기록.

---

## 61. 2026-11-18 — 처방 영구 삭제 및 검증 기반 질병 동기화

### 이슈
- 처방 JSON 분석 후 '확인한 약 묶음 등록' 버튼 클릭이 백그라운드 새 렌더로 사라진 상태에서 실패하거나, 삭제 표시만 남은 같은 처방이 새 등록을 막음.
- 기존 삭제 처방이 영구 삭제되지 않고 복원 가능 묶음으로 쌓임. 두 기기가 동일한 서버 원본을 보지 못하는 상황에서 수정 분기가 안전하게 병합되지 않음.

### 조치
- `illness-care.js`에서 `prescriptionJsonForm`이 `pendingPrescription` 미리보기를 다시 렌더하도록 변경. 삭제된 묶음을 중복 판정에서 제외하고 확정 저장 실패 시 무조건 완료를 표시하지 않음.
- `delete-group`은 영구 삭제로 동작. 연결된 과거 복용 이벤트도 삭제됨을 확인창에 표시. 기존 삭제 보관분은 `purge-archived-groups`으로 일괄 정리할 수 있음. 별도의 `deletedAt` 묶음을 신규 생성하지 않음.
- `mergeEpisodeSafe(base,local,remote)` 및 `mergePendingOnRemote` 도입: 검증된 기존 서버 snapshot과 기대 revision이 정확히 일치할 때만 3자 병합. 동일 event id의 상충 수정·삭제 대 수정은 충돌로 남김. 비중첩 체온·약 기록 추가/수정은 합침. 병합 데이터는 즉시 로컬 대기 큐로 저장하고 서버 원본의 revision으로 재시도; 서버 저장 후 별도 재조회로 검증. 자동 재시도 최대 2회.
- `absorbServer`의 `Boolean(local.revision)` 근거 자동 서버 덮어쓰기 삭제. 원본 검증 baseline이 없는 기기 기록은 우선 보존하고 충돌 상태 표시.
- `index.html`: 질병 JS cache-bust `20261118-sync-merge-v2`.
- `tests/illness-care.test.js`: 독립 갱신 병합·동일 항목 충돌·삭제 방어·검증되지 않은 원본 보호 및 영구 삭제 회귀 테스트.

### 운영 서버 데이터
- 사용자가 삭제 보관된 이전 처방의 영구 제거를 직접 요청. 2026-11-18에 공유 Google Sheet의 `ILLNESS_LOG!B2:C2`를 백업본 대신 서버 코드 직접 변경 없이 데이터와 revision만 갱신: 기존 `deletedAt` 묶음 7개/복용 이벤트 13건 삭제. 해당 시점 체온 16개·진료 1개·기존 개별 처방 1개와 나머지 필드는 그대로. 재조회에서 묶음 0개 확인.
- **주의:** 과거 폰의 미동기화 큐가 남아 있으면 그 기록을 지우지 말 것. 충돌 보호 UI 및 기기별 백업을 먼저 확인하고 서버와 합쳐야 함. GAS 기존 웹앱 배포와 GitHub Pages 배포를 혼동하지 말 것.

### 다음 작업/QA
- 각 기기에서 `서버 기록 다시 조회` 후 상단 `서버 조회 완료 · 대기 0건` 또는 충돌/서버 대기 상태 확인. 구형 캐시 강제 재설정 대신 cache-bust로 코드 갱신. 충돌이 있다면 **두 기기 원본 백업을 확인하고 선택**, 일방 강제 덮어쓰기 금지.
- Pages Actions 검사 성공과 실제 배포를 확인해야 함. GAS Code.gs 최신 함수가 운영 웹앱에서 실행되는지도 별도 확인.

---

# YUHA-CARE 전체 구현·운영·작업 인수인계서

> **중요: 다음 작업 세션을 위한 시작 문서 (Single Source of Handoff)**  
> 문서 기준일: **2026-11-15 (KST)** — 기기별 마지막 열람 탭 자동 복원  
> 정본 코드: GitHub 저장소 `hossea123456789-design/YUHA-CARE`, `main` 브랜치  
> 정본 화면: https://hossea123456789-design.github.io/YUHA-CARE/  
> 목적: 이전 대화를 보지 못하는 개발자/ChatGPT 세션도 현재 구현, 판단 배경, 배포 방법, 미해결 이슈를 이해하고 **기존 데이터를 보존하며 동일 프로젝트를 이어서 개발**하도록 한다.
>
 > **최신 설계 우선:** 다음 세션은 §45~51과 최신 main을 먼저 확인한다. 특히 **§50 아내 회복 8번째 지표·단일 종합점수**를 확인한다. 과거 §45의 N:S 신규 필드 배치는 이후 수정된 초기안이다. 운영 정본은 A:M 보존, 기존 중복 2차 낮잠 제목 N:O 유지, 신규 관찰 필드 P:U 사용이다. 백엔드 코드·실제 배포 상태를 구분해 판단한다.

## 0. 필수 인수인계 규칙 (앞으로 반드시 준수)

1. **모든 코드 수정 요청의 첫 단계:** 이 MD와 최신 GitHub `README.md`, 실제 `main`의 관련 파일을 읽고 정확히 현행 구현부터 확인한다. 과거 응답의 코드 스냅샷이 아니라 실제 저장소를 기준으로 한다.
2. **모든 코드 수정 요청의 마지막 단계:** 소스와 함께 **이 `YUHA_CARE_HANDOFF.md`도 업데이트한다.** 변경 일시, 요구사항/문제 재현, 설계 결정 이유, 코드·데이터 영향, 검증, 커밋, 배포 결과, 남은 문제까지 기록한다. 필요한 경우 README도 갱신한다. 이 규칙은 이 스레드에서 이어지는 수정뿐 아니라 다른 세션의 작업에도 동일하다.
3. 사용자는 **`main` 직접 수정과 GitHub Pages 자동 배포**를 원한다. 불필요한 브랜치 생성·PR·권한 허용 팝업·HTML 미리보기 파일을 만드는 대신 기존 GitHub 연결 기능으로 실제 적용한다. 앱 배포 여부까지 GitHub Actions 실행의 **마지막 커밋 SHA와 conclusion=success**로 확인한다.
4. **사용자 수정 요청과 별개로 기능·동작·디자인을 임의 변경하지 않는다.** 특히 다음 세션에서 기존 체크리스트의 실제 내용, 체크 여부, 수면 데이터, 스프레드시트 값, API URL을 바꾸거나 초기화하지 않는다.
5. **UI 작업은 모바일 중심**(주로 320/360/390px, 태블릿 768px)이며 기존 데이터·캐시·저장·충돌처리 동작을 유지한다. 자바스크립트 문법 검사와 실제 반응형 화면/탭 전환/상태 변경 확인을 권장한다.
6. 변경 중 문제가 발생해도 무조건 서버 데이터를 초기화하거나 `resetServerData()`를 호출하면 안 된다. **`CHECKLIST_DB`의 기존 JSON(B열), `SLEEP_LOG`, `APP_SETTINGS`는 보존 대상이다.**
7. 사용자는 코드를 직접 복사·배포하는 단계를 최소화하기 원한다. **GitHub 커밋·Pages 배포는 가능한 MCP 도구로 직접 수행한다.** 단, Google Apps Script 프로젝트 자체의 코드 갱신/배포는 GitHub Pages 배포와 별개이며, 현재 확인된 도구가 Apps Script 배포를 지원하지 않으면 사용자에게 **그 단계만** 정확히 안내하고 서버 반영을 완료했다고 주장하지 않는다.
8. 완료 보고에서는 **코드 반영 / GitHub Pages 배포 성공 / 실제 모바일 QA / Apps Script 백엔드 배포 / Google Sheets 데이터 적용**을 서로 다른 상태로 구분한다. 실측하거나 실행하지 않은 것은 성공이라고 단정하지 않는다.
9. 프로젝트 기록은 **문서로 계속 누적·갱신하는 운영 방식**이며, 별도 자동 백그라운드 작업이 설정된 것은 아니다. 다음 세션에서 이 문서를 읽고 작업 후 함께 갱신하는 것이 후속 작업의 필수 절차다.
10. 외부 공개 GitHub에 실제 육아 기록(JSON), 비밀 키, 인증 토큰, 인증 쿠키, 개인 식별정보를 복제하거나 올리지 않는다. 앱 소스와 API URL 자체는 이미 공개되어 있으므로 접근 제어를 URL 비밀성에 의존하지 않는다.

## 1. 프로젝트 개요

### 1.1 제품과 핵심 목표
- 제품명: **유하 육아 도구 모음 (YUHA-CARE)**. 아이의 어린이집·외출·청소 준비를 위한 **공동 체크리스트**, 월별 **수면 점수 히트맵**, **시간대별 수면 기록 및 자동 저장**, 설정(작은 제목 관리·생년월일)을 한 웹앱에 통합.
- 기기: 삼성/Android 모바일 브라우저 사용이 주요 상황. PC와 태블릿도 동작해야 한다.
- 사용자 의도: **빠르고 조용한 UI, 기기에 저장된 정보는 즉시 표시, 실제 Google Sheets 동기화는 자동으로**. 사소한 체크마다 기다리거나 전체 목록이 깜박이면 안 된다.
- 연결 주소 입력 없이 모든 기기에서 같은 DB를 이용. 최초 접속 또는 서버 데이터 확인 시 지연이 있더라도 기존 기기 캐시 UI를 우선 렌더한다.

### 1.2 참조 링크
- GitHub: https://github.com/hossea123456789-design/YUHA-CARE
- GitHub Pages: https://hossea123456789-design.github.io/YUHA-CARE/
- Actions: https://github.com/hossea123456789-design/YUHA-CARE/actions
- 백엔드 저장소 코드: https://github.com/hossea123456789-design/YUHA-CARE/blob/main/apps-script/Code.gs
- UI 메인 코드: https://github.com/hossea123456789-design/YUHA-CARE/blob/main/index.html
- 디자인 시스템: https://github.com/hossea123456789-design/YUHA-CARE/blob/main/design.css
- Google Sheets 저장소: 기존 연동 스프레드시트(`Code.gs`는 `SpreadsheetApp.getActiveSpreadsheet()`를 사용). **실제 DB 내용은 GitHub에 넣지 않는다.**
- Apps Script `/exec`: `config.js`의 `window.YUHA_GAS_WEBAPP_URL`이 정본. 기존 사용자 지정 URL을 임의 변경하지 않는다.

## 2. 아키텍처 및 통신 방식

```text
Android / tablet / desktop
  ↓ open HTTPS
GitHub Pages: index.html + design.css + config.js + bridge-client.js
  ├─ localStorage: 체크리스트 캐시, 수면 월별 캐시, 서버 기준값, 미동기화 편집 큐
  ├─ 체크리스트 즉시 UI + 로컬 저장, 최근 입력·터치 종료 후 약 2초 idle 묶음 저장
  ├─ 수면 필드별 편집 큐 + 충돌 감지
  └─ 숨겨진 Apps Script iframe (브리지/메시지 중계)
         ↓ postMessage(origin + nonce 검사)
Google Apps Script 웹앱 /exec
  └─ apps-script/Code.gs 한 파일
      ├─ HtmlService 브리지 응답을 문자열로 동적 생성
      ├─ google.script.run 호출 전달
      ├─ getAppData / saveAppData (체크리스트)
      └─ getSleepMonth / syncSleepChanges (수면)
          ↓ SpreadsheetApp
Google Sheets: CHECKLIST_DB / SLEEP_LOG / APP_SETTINGS / MENTAL_LOG / MENTAL_AUDIT_LOG
```

### 2.1 GitHub Pages와 Apps Script의 역할 구분
- **사용자에게 보여지는 HTML/CSS/JS는 오직 GitHub Pages**에서 관리. Google Sheets는 HTML 저장소가 아니다.
- 브라우저의 다른 도메인에서 `google.script.run`을 직접 호출할 수 없으므로, `bridge-client.js`가 숨겨진 iframe을 생성해 Apps Script HtmlService와 `postMessage`로 통신한다.
- 별도의 `apps-script/Bridge.html`은 **없다.** 중계 HTML 문자열은 `Code.gs`의 `serveYuhaBridge_(e)`가 생성한다. `doGet(e)`에서 `bridge=1` 요청을 처리한다.
- `bridge-client.js`는 응답 nonce 및 Google 발신 origin을 확인하며, 서버 측 브리지는 GitHub Pages origin과 nonce를 확인한다. 현행 허용 메서드는 `getAppData`, `saveAppData`, `getSleepMonth`, `syncSleepChanges`, `getMentalMonth`, `syncMentalEntry`, `reportMentalClientEvents`, `getMentalAuditLog` 8개.
- `bridge-client.js`가 `window.google.script.run` 프록시를 제공한다. 실제 화면 코드 `index.html`은 기존 Apps Script 호출과 유사하게 `google.script.run.withSuccessHandler(...).withFailureHandler(...).method(...)`를 사용.
- `window.YuhaDBBridge`의 `connected()` 및 `reconnect()`가 제공된다.
- 18초 브리지 초기 연결 경고, RPC 응답 타임아웃 65초. 연결 오류 상태는 우측 상단에 표현된다.
- **접근 제어 주의:** `postMessage` origin 검사와 공개 앱 URL은 서버 인증/인가의 대체재가 아니다. 공개 `/exec` 배포 권한과 서버 데이터 쓰기 권한은 별도로 검토해야 한다.

## 3. 저장소 파일 구성과 배포

| 경로 | 목적 | 변경할 상황 |
| --- | --- | --- |
| `index.html` | HTML 골격, 화면 렌더링, 체크리스트/수면 점수 계산 및 상태 머신, UI 이벤트 | 기능/상호작용/점수/저장 클라이언트 |
| `design.css` | 전역·모바일 스타일, 헤더/탭/수면 표/히트맵/진행 표시 | 시각 디자인, 레이아웃, 반응형 |
| `bridge-client.js` | 외부 Apps Script 연결, 통신 nonce, 메서드 프록시, 연결 상태 이벤트 | 연결 오류, 타임아웃, 재연결 |
| `mental.js`, `mental.css`, `mental-diagnostics.js` | 아내 회복·편지·PIN·진단 로그 | 회복·동기화·보안 관련 UX |
| `sleep-monthly.js` | 월간 수면 통계 및 학술적 한계 표시 | 월별 수면 해석 |
| `history-export.js` | 수면·회복 XML 내보내기·기간 지정·관찰 지표 해설 | XML 구조·출력 변경 |
| `tests/` | 회귀 자동 테스트 | 기능 및 데이터 보호 테스트 |
| `config.js` | 모든 기기에서 공통으로 사용할 기존 Apps Script 웹앱 URL | 백엔드 배포 주소가 실제로 변경된 경우만 |
| `apps-script/Code.gs` | Apps Script 백엔드/Sheets DB CRUD/HTML 중계 생성 | 서버 데이터 형식·API·새 필드 |
| `.github/workflows/pages.yml` | `main` push 시 GitHub Pages Actions 배포 | 배포 파일 추가/워크플로 변경 |
| `README.md` | 빠른 설치·소개·기본 주의사항 | 사용자 대상 사용법 변경 |
| **`YUHA_CARE_HANDOFF.md`** | **상세 개발/운영 인수인계서 — 현재 문서** | **매번 코드 수정과 함께 갱신** |

### 3.1 GitHub Pages 배포 절차
1. `main`의 소스 파일을 수정한다. 권장: 관련 파일과 이 MD/README를 한 흐름에서 갱신한다.
2. `.github/workflows/pages.yml`은 `main` push에 자동 반응한다. `workflow_dispatch`도 선언되어 있다.
3. 워크플로는 `public-site`를 만든 뒤 **`index.html`, `design.css`, `mental.css`, `mental.js`, `mental-diagnostics.js`, `bridge-client.js`, `config.js`, `sleep-monthly.js`, `history-export.js`, 편지 SVG 2개를 복사**해 Pages artifact를 올리고 `actions/deploy-pages@v4`로 배포한다. **Apps Script 코드 및 본 문서는 GitHub 저장소에는 존재하지만 공개 Pages 산출물에는 포함하지 않는다.**
4. 최신 `main` commit SHA와 최신 Actions run의 `head_sha`가 같은지, 전체 `status=completed` 및 `conclusion=success`인지, `deploy-pages` 단계도 성공인지 확인한다.
5. 정적 CSS/JS 내용 변경 시 브라우저 캐시로 이전 화면이 남을 수 있다. `index.html`에서 `design.css?v=...` 등 참조의 버전을 갱신하고 새로고침한다.
6. 실제 GUI가 필요하면 320/360/390px 모바일, 768px 태블릿에서 시각 확인한다. 브라우저/렌더링 테스트가 불가능하면 **문법·배포 검증까지만 됐다고 명시**한다.

### 3.2 Apps Script 백엔드 배포는 별도
- GitHub `apps-script/Code.gs`의 내용이 바뀌었다고 실제 Apps Script 프로젝트가 자동 갱신되는 구조가 **아니다**.
- 백엔드 수정 시 스프레드시트와 연결된 Apps Script 편집기에서 **최신 `Code.gs` 적용 → 기존 웹앱 배포 관리 → 새 버전으로 갱신**이 필요하다. 기존 `/exec` URL을 재사용할 수 있는 경우가 많다.
- 특별히 `SLEEP_LOG`의 2차 낮잠 L:M 열 지원(`nap2Supported: true`)은 백엔드 최신 버전이 있어야 실제 서버 저장이 가능하다. **과거 대화에서 GitHub `Code.gs` 업데이트 사실은 확인되나 Apps Script 실제 새 버전 배포 완료까지는 검증된 상태가 아니다.**
- 앱은 옛 서버를 감지하면 2차 낮잠 필드를 서버에 무리하게 보내지 않고 기기에 보관한 뒤 재배포 안내를 보여준다.
- 배포 여부 확인: `getSleepMonth`의 응답에 `nap2Supported: true`, `schemaVersion: 2`가 실제로 반환되는지 검증.
- 사용자의 데이터를 보존하려면 새 스프레드시트 생성, 기존 DB 삭제 또는 기본 데이터 재설치가 아니라 **기존 프로젝트 및 기존 시트에 소스만 배포**해야 한다.

## 4. DB 데이터 구조와 보호 원칙

### 4.1 `CHECKLIST_DB`
- 시트 헤더 A:D = `key`, `value_json`, `updated_at`, `memo`.
- `key = checklist` 행의 `value_json`에 탭별 체크리스트 전체 객체 JSON을 저장. 현행 사용자 편집 내용이 원본이다.
- 객체 예시:

```json
{
  "daycare": {
    "label": "얼집",
    "title": "얼집 준비물",
    "sections": [
      {
        "id": "기존-구역-ID",
        "title": "상시 준비",
        "items": [
          {"id": "기존-항목-ID", "text": "기존 입력 내용", "checked": true}
        ]
      }
    ]
  },
  "outing": {"label": "외출", "title": "외출 ...", "sections": []},
  "daily": {"label": "매일 청소", "title": "매일 ...", "sections": []},
  "weekly": {"label": "주말 청소", "title": "주말 ...", "sections": []}
}
```

- **현재 내용은 기본 샘플 코드의 목록과 다를 수 있다.** `getDefaultData_()`는 최초 초기화용이며 현재 사용자 실제 데이터를 교체하는 데 쓰면 안 된다.
- `getAppData()`는 6시간 TTL의 Apps Script CacheService를 우선 활용, 시트에 값이 없다면 최초 기본값 저장. `saveAppData()`는 전체 JSON을 새 timestamp와 함께 저장한다.
- `resetServerData()`는 **원본 체크리스트를 기본값으로 덮어쓰는 파괴적 기능이므로 임의 호출 금지**.
- 클라이언트의 `현재 탭 체크 해제` / `전체 체크 해제`는 **항목 삭제가 아니라 체크 상태 초기화** 용도다. 개별 탭의 제목·항목 수정/삭제는 별도.

### 4.2 `SLEEP_LOG`
- 1행 헤더 / 2행부터 날짜별 1행. 앱은 로컬 날짜 문자열 `YYYY-MM-DD`를 사용.
- 현재 열 매핑:

| 열 | 내용 | 클라이언트 필드 / 처리 |
| --- | --- | --- |
| A | 기준일 | `dateKey`, 기상일 기준 |
| B | 요일 | 시트 계산 또는 백엔드 채움 |
| C | 침대 입실 | `bedTime` |
| D | 실제 잠든 시각 | `asleepTime` |
| E | 1차 낮잠 시작 | `napStart` |
| F | 1차 낮잠 종료 | `napEnd` |
| G | 당일 아침 기상 | `wakeTime` |
| H | 밤잠 시간 | 시트 수식(전날 D열 → 당일 G열) |
| I | 낮잠 시간 | 1차(E/F) + 2차(L/M) 낮잠 합계 수식 |
| J | 총 수면 | H+I 수식 |
| K | 최종 수정 | 서버 timestamp |
| L | **2차 낮잠 시작** | `nap2Start` |
| M | **2차 낮잠 종료** | `nap2End` |

- `ensureNap2Columns_(sheet)`: L:M 헤더가 없을 때 **기존 A:K 값을 보존**하며 열을 추가, 기존 행의 I열 낮잠 합계 수식을 재계산한다. L:M에 예상치 못한 기존 값이 있으면 오류로 중단해 덮어쓰기를 방지한다.
- `syncSleepChanges({edits})`: 필드별 변경 작업 최대 120건, `expectedValue` 기반 충돌 확인, `LockService.getScriptLock().tryLock(2500)` 사용, 적용 결과 `applied`/`conflicts` 반환. 동일 값 재전송은 멱등으로 취급.
- 서버 충돌 시 클라이언트는 기록을 보존하고 사용자에게 선택 화면을 보여준다. 충돌 기록을 사용자 동의 없이 버리거나 덮지 않는다.
- 각 시각은 `HH:MM`. `napIntervals`는 기록된 각 낮잠의 시작/종료가 모두 있어야 합산하며, 종료가 시작보다 늦고 각 낮잠이 6시간 이하이며 둘이 겹치지 않아야 유효하다.
- 밤잠과 해당 날짜 총수면은 **전날 밤 입실/실제 취침과 당일 기상**을 혼동하지 말 것. 클라이언트의 `nightDuration(dateKey)`를 참조한다.

### 4.3 `APP_SETTINGS`
- 아기 생년월일을 저장하는 설정 시트. `getChildBirthDate_()` / `syncSleepChanges` 프로필 변경 처리 참고.
- 날짜별 월령을 계산해 연령별 수면 권고 범위를 바꾼다.
- 생년월일은 앱 설정 UI에서 수정하며 원본 서버 값과 로컬 변경 큐가 충돌하지 않아야 한다.

## 5. 체크리스트 UI와 자동 저장

### 5.1 탭·체크리스트 구성
- 탭 순서: `daycare` (얼집) → `sleep` (수면 기록) → `mental` (아내 회복) → `outing` (외출) → `daily` (매일 청소) → `weekly` (주말 청소) → `settings` (설정).
- 네비게이션: 탭 아이콘+이름, 가로 스와이프, 선택된 탭은 강조. 전환 시 메뉴 안의 **가로 스크롤만** 조정하며 상단 전체가 튀거나 헤더 높이가 달라지면 안 된다.
- 얼집/외출/매일/주말 탭마다 별도의 진행률. **전체 탭 항목 합계를 상단 하나의 진행률로 쓰지 않는다.**
- 예: 얼집 13/14개라면 얼집 탭에서 93%; 외출 탭은 외출 항목만 계산. 수면·설정은 체크리스트 진행률 대상이 아니나 **상단 헤더의 물리적 높이는 유지**.
- 구역(작은 제목) 추가·이름 변경·정렬·삭제, 항목 추가·체크·수정·삭제·롱프레스 드래그, 구역별 체크 해제 및 전체/현재 탭 체크 해제 기능.
- 사용자가 입력한 실제 제목·항목을 기본값으로 되돌리지 않는다. 롱프레스 이동 시 상하 또는 구역 간 순서가 저장 데이터와 같아야 한다.

### 5.2 2026-10-21 연속 체크 UX 수정 (중요)
- 이전 문제: **체크 1번마다 `render()`로 체크리스트 전체 DOM을 새로 만들고, 450ms 안에 저장을 시작해** 연속 터치가 중단/지연되고 네트워크 상태 표시가 과도하게 노출됐다.
- 현재 구현은 `createItemElement()`의 체크박스/항목명 터치 처리에서 **`updateChecklistCheckUI(row, sectionId, checked)`**만 호출한다. 이 함수는 **현재 행의 checked 클래스·checkbox 값, 구역 카운터, 패널 카운터, 상단 해당 탭 진행률만 갱신**한다. 정상 체크는 전체 DOM 재생성 금지.
- `scheduleSave()`는 `checklistDirty=true`, `checklistVersion++`로 표시하고 **로컬 캐시 즉시 저장**. `CHECKLIST_SAVE_IDLE_MS = 2000`; 마지막 체크/터치 종료 후 2초 추가 입력이 없을 때 서버 저장 시작. 연속 체크는 묶어서 전송.
- `saveNow()`는 데이터 존재/인터넷 연결/idle 지연/서버 초기 조회 여부/이미 서버 저장 중 여부를 확인. 저장할 당시 버전(`savingVersion`)을 기록하고, 저장 도중 추가 수정이 들어오면 다음 묶음 저장으로 넘겨 **마지막 변경을 유실하지 않도록** 함.
- 체크리스트 서버 저장은 여전히 JSON **전체 스냅샷** 쓰기다. 두 기기가 **동시에** 다른 항목을 수정하는 경우 서버 차원의 revision compare-and-swap이 없어서 **last-write-wins 위험**이 남는다. 현재 클라이언트는 서버 **조회 시** 수정시각 차이가 있으면 사용자 선택을 요청하지만 이것만으로 모든 동시 수정 경합을 해결하지는 못한다. 향후 개선 우선 검토 항목.
- 저장 실패/오프라인 시 `dirty=true`를 유지하고 기기 데이터 보존. 다시 연결되면 서버를 먼저 확인한 뒤 처리.
- ※ 캐시/자동 저장 안정성은 최우선. 빠른 체크를 위해 데이터 유실 위험을 늘리는 리팩터링 금지.

### 5.3 체크리스트 캐시
- 로컬 키: `yuha_shared_checklist_client_cache_v1`.
- 값: `data`, `updatedAt`, `dirty`, `cachedAt`.
- 앱 최초 화면은 서버 응답을 기다리지 않고 캐시된 얼집 정보를 바로 렌더하는 bootstrap 코드가 있다.
- 새 기기는 캐시가 없어서 최초 한 번 서버 조회 필요. 이미 저장된 캐시가 있으면 먼저 보여주고 비동기 조회.
- 주의: 서버에서 데이터가 바뀌었을 때 로컬의 미동기화 dirty 데이터를 무조건 덮어쓰지 않는다.

## 6. 우측 상단 연결 상태 및 초소형 저장 프로그래스

### 6.1 디자인·상호작용 결정의 흐름
- 최초: 하단 중앙의 큰 네온 저장 토스트 + % → **너무 크고 오래 뜸**, 체크 연속 사용 방해.
- 개선 1: 작은 하단 토스트, 서버 작업 때만 표시, 체크 완료 시 벡터 체크 애니메이션.
- 개선 2: `~68%`의 물결 기호가 마이너스처럼 보임 → **물결 기호 제거**. 단, 계산 수치는 실제 서버 전송률이 아님.
- 개선 3: 상단 체크리스트 달성률 바에 네온을 잘못 적용 → 실제 요구는 **서버 저장 프로그래스** 연출. 두 진행률은 역할이 완전히 다르다.
- 개선 4: 하단 토스트를 없애고 우측 상단 `연결됨` 옆에 초소형 저장 상태로 통합. **네모 배경/테두리/그림자 없는 인라인** 형태.
- 개선 5 (2026-10-21 최신): 진행 막대와 숫자가 멀고 숫자가 `연결됨`에 붙어 보이며 로딩 상황 인지가 어려웠다. 현재 **위쪽 작고 선명한 `저장 중 / 불러오는 중 / 동기화 중` 텍스트 + 펄스 점**, 아래쪽 **왼쪽 얇은 바 / 가까운 오른쪽 퍼센트 또는 성공 체크**의 2단 초소형 구조로 수정. 연결됨 배지와 간격 확보. **박스는 다시 만들지 않음.**

### 6.2 현재 요소와 수치
- HTML: `header > .brand-bar > .header-status-group` 안에 `#appProgress`(저장/조회 상태) + `#connectionState`(연결 상태). 상태 영역의 폭을 미리 확보해 저장 중 갑자기 헤더가 커지지 않도록 한다.
- `#appProgressActivity`: 현재 작업을 설명하는 미니 라벨 + 맥동 점. 작업 진행 중 눈에 띄도록 하되 헤더 높이는 고정.
- `#appProgressTrack` / `#appProgressFill`: **왼쪽 진행 바**, `#appProgressPercent`: **오른쪽 숫자**.
- 완료 시 퍼센트 자리를 `.progress-success-svg`의 체크 아이콘이 대체. SVG 선 그리기 애니메이션, 별도 박스 없음.
- `#connectionState`: 우측 끝 항상 표시. 연결 중/연결됨/오프라인/오류 상태; 서버 저장 진행률과 혼동 금지.
- `setProgressVisual` / `showAppProgress` / `estimatedRequestPercent`: 실제 파일 `index.html` 참조.
- **진행 중 퍼센트는 UI 표시용 추정치**: 대략 5~92% 범위로 경과 시간에 따라 갱신, **성공 응답에서만 100%**. 실제 서버가 실시간 백분율을 제공하지 않는다. 이를 실제 전송량이라고 오인시키면 안 된다.
- 타이머 기준(문서 작성 당시): 진행 상태 갱신 170ms, 일반 알림 표시 지연 170ms, 체크리스트 저장은 850ms 이상 서버 응답이 늦을 때만 표시; 성공 표시 약 820ms(체크리스트 580ms), 오류 약 1650ms. 빠른 체크리스트 저장은 토스트/표시 깜빡임 억제.
- UI의 체크리스트 탭 진행률(예: 93%)은 실제 체크 항목 비율. **서버 저장 진행률(예: 68%)과 다르다.**
- `design.css`의 후반부에 헤더 micro-sync 관련 우선순위가 높은 CSS 오버라이드가 많다. 스타일 변경 시 새 규칙이 이전 `!important` 규칙에 묻히지 않는지 **컴퓨티드 스타일/실제 화면 확인**이 필요하다.
- 매우 좁은 320px 장치에서 로고/제목, 초소형 저장 표시, 연결됨 배지가 한 줄에 맞는지 재검증한다.

## 7. 수면 기록 UI/DB/자동 동기화

### 7.1 표시
- 월간 히트맵: 날짜를 **셀의 좌상단 작은 글씨**, 가운데 **수면 점수**. 앱의 초록 계열과 혼동되지 않는 별도 팔레트: 짙은 파랑(90~100), 연한 파랑(80~89), 노랑(65~79), 분홍(0~64), 부분 기록/미기록 중립색.
- 날짜 클릭 시 상세 패널에 밤잠/낮잠/총수면, 평가 점수 및 근거. 계산식·감점/가중치 상세는 펼쳐지는 `details`; 날짜 클릭 시 펼쳐진 상태로 표시. 공인 수면 권고와 자체 휴리스틱을 구별.
- 주간(월~일)/월 전체 입력표. **기상일 기준**으로 한 행에서 오늘 아침 기상, 오늘 낮잠, 오늘 밤 입실 및 잠듦을 기록한다.
- 1차 낮잠 시작/종료는 **가로 한 행**. 해당 날짜의 **작은 `[+]` 버튼**으로 2차 낮잠을 편집한다. 이미 2차 낮잠을 기록했어도 **표의 행 높이를 늘리지 않는다**.
- `[+]`를 누르면 작은 임시 팝업에서 2차 시작/종료의 시간 버튼을 확인. 각 시간 버튼은 **기존 1차/밤잠과 동일한 시계형 시간 선택 모달**을 연다. 브라우저 기본 `input[type=time]`을 팝업 안에 별도로 두지 않는다. 편집 후 복귀, 삭제·닫기·바깥 터치 닫기를 지원.
- 수면 기록 팝업을 닫거나 편집할 때 백그라운드 스크롤/모바일 시간 선택기 리사이즈만으로 갑자기 닫혀서는 안 된다.

### 7.2 캐시/동기화
- 로컬 키/접두어:
  - `SLEEP_MONTH_CACHE = yuha_sleep_month_v5_` — 월별 반영된 기록
  - `SLEEP_SERVER_CACHE = yuha_sleep_server_v5_` — 서버에서 조회한 원본 스냅샷
  - `SLEEP_PENDING_KEY = yuha_sleep_pending_v5` — 날짜·필드별 미동기화 편집
  - `SLEEP_CACHE_MODE_KEY = yuha_sleep_cache_mode_v3`
  - `SLEEP_BIRTH_KEY = yuha_sleep_birth_v3`
- `queueSleepEdit`는 편집 시 로컬에 먼저 반영하고 pending queue에 `expectedValue`와 함께 넣는다. `requestSleepSync`는 약 420ms 이후 필드별 변경을 API에 보내며 충돌 시 선택 UI로 분기한다.
- `getSleepMonth`로 월별 서버 기록을 조회한 뒤, pending 변경을 다시 덧씌워 **서버 응답 때문에 기기 수정이 사라지지 않도록** 한다.
- 옛 백엔드 `nap2Supported!==true`인 경우 `nap2Start`/`nap2End`는 서버 전송에서 제외, 로컬에 보존. 최신 `Code.gs` 배포가 필요하다는 상태를 알린다.
- 네트워크 재연결 시 관련 월 조회 → 서버 기준값 확인 → 미동기화 필드 재적용/재시도. 충돌 해결과 재시도 UI를 임의 삭제하지 않는다.
- 밤잠·낮잠·총수면의 과거 데이터와 기존 `CHECKLIST_DB` JSON은 변경하지 않는다.

## 8. 수면 점수: 실제 구현 근거 및 제한

> 중요: **의료 검증 점수 아님.** 사용자 요청에 따라 복합 요소를 정교하게 반영했으나, 공식 권고는 연령별 *총수면량*이고 아래 세부 감점 가중치/각성 간격은 **앱 자체의 설명 가능한 휴리스틱**이다. 기상 상태/수면 무호흡/밤중 각성/수면 구조는 입력되지 않으며 점수에 포함되지 않는다.

### 8.1 월령별 총수면 권고 (`sleepRecommendation`)
- 4~11개월: 12~16시간/일
- 12~35개월: 11~14시간/일
- 36~71개월: 10~13시간/일
- 그 외 자동평가 제외
- 관련 권고 참조: https://pmc.ncbi.nlm.nih.gov/articles/PMC4877308/ 및 https://www.cdc.gov/sleep/about/

### 8.2 평가 차원 (최대 가중치 합 100)
| 항목 | 최대 가중치 | 실제 앱 구현의 감점/평가 방법 |
| --- | ---: | --- |
| 24시간 총수면량 | 42 | 월령별 권고 범위를 30분 벗어날 때마다 2점, 최대 42점 감점 |
| 밤잠 길이 | 18 | 8~13시간 넓은 앱 관찰 구간, 30분 차이마다 2점 감점, 최대 18점 |
| 입실→실제 취침 | 12 | 30분 초과분 15분마다 2점 감점, 최대 12점. 양쪽 시각이 모두 있어야 반영 |
| 최근 7일 규칙성 | 16 | 과거 취침·기상 데이터가 각 3일 이상 있는 경우, 최근 7일과의 시계시간 차이 중앙값 비교. 평균 차이 30분 초과분 15분마다 2점, 최대 16점 |
| 낮잠 배치·각성 간격 | 12 | 기록된 기상→첫 낮잠, 1·2차 사이, 마지막 낮잠→밤잠의 간격 검토. 지나치게 짧거나 긴 간격에 내부 규칙 감점, 최대 12점 |

- **낮잠 1회 vs 2회 자체를 평가하지 않는다.** 총수면량과 간격 배치에 따라 평가하며 횟수만으로 감점하지 않는다.
- 정보가 없는 평가항목은 자동으로 빠지며 **획득점 / 평가 가능한 가중치 × 100**을 반올림한 점수가 노출된다. `coverage`는 반영된 가중치의 합으로, **평가 반영률**로 표시된다. 저반영률(75 미만)은 `잠정`으로 표시.
- 낮잠 시작만 기록하거나 종료가 비정상/시간 겹침이면 계산 보류. 빈 기록은 무조건 0점이 아니라 미기록/부분 기록.
- 이 방식은 **가중치가 낮은 입력값의 부재가 역설적으로 점수를 높일 수 있는 제한**이 있다. 다음 개선 시 최소 정보 요구/신뢰도 판정 및 점수 추정의 근거를 검토한다. 단, 수면 의료 진단처럼 서술하면 안 된다.
- 참고 연구: NSF 수면 규칙성 https://pubmed.ncbi.nlm.nih.gov/37684151/ / 낮잠 전환 https://pmc.ncbi.nlm.nih.gov/articles/PMC9636905/
- 향후 과학적 정교화를 원하면 밤중 각성, 수면에 들기까지 걸린 시간의 측정 오차, 기상 후 컨디션, 낮잠 전환기 추세 등을 추가 기록하는 것이 우선이다. 임의 가중치만 늘려 객관성을 과장하지 않는다.

## 9. 중요했던 사용자 피드백과 결정 연혁

| 시점 | 문제/요구 | 확정한 해결 방향 |
| --- | --- | --- |
| 2026년 10월 이전~초 | 체크리스트(얼집/외출/청소)와 수면 기록을 한 앱에서 공동 사용하고 자동 저장 | Google Sheets 원본, Apps Script API, 로컬 캐시 |
| 10월 중순 | 화면 코드를 Google Apps Script에 계속 두고 싶지 않음 | UI는 GitHub Pages, API만 Apps Script, 데이터는 Sheets. 별도 브리지 HTML 파일 없이 `Code.gs`에서 HTML 응답 생성 |
| 10월 중순 | 기기마다 `/exec` 주소 입력하기 불편 | `config.js`에 공통 주소 고정, 기기별 팝업 제거 |
| 10월 중순 | 휴대폰 화면이 심하게 축소됨 | `meta viewport` 추가, 반응형 모바일 디자인 |
| 10월 중순 | 최초 서버 조회 지연에 빈 화면 | 로컬 캐시 UI 먼저 표시, 서버 확인은 백그라운드 |
| 10월 중순 | 연결 여부를 확인하기 어려움 | `연결 중/연결됨/오프라인/오류`를 우측 상단 고정 표시 |
| 10월 중순 | 저장 토스트가 크고 오래 노출, 탭 전환에서도 뜸 | 실제 서버 작업 중심, 짧은 표시. 이후 우측 상단 초소형 표시로 대체 |
| 10월 중순 | 앱 전체 디자인 촌스러움 | `design.css` 중심 모바일 디자인 시스템, 일관된 카드/탭/모달, 민트/오프화이트 계열 |
| 10월 중순 | 수면 낮잠 입력 세로 두 줄 | 1차 낮잠 시작/종료 가로 한 줄 |
| 10월 중순 | 수면 히트맵이 앱 초록색과 혼동, 단순 점수 | 파랑/노랑/분홍 점수 팔레트, 작은 좌상단 날짜/중앙 점수, 클릭 시 상세 계산 |
| 10월 중순 | 2차 낮잠 선택 입력·수면 점수 정교화 | 선택 가능한 2차 낮잠과 다차원 참고 점수, DB L:M 열, 하위 버전 서버 호환 처리 |
| 10월 중순 | 2차 낮잠으로 행 높이가 커짐 | **오른쪽 작은 `[+]`만 표시**, 미니 팝업에서 시간 확인/선택. 행 높이는 불변 |
| 10월 중순 | 2차 낮잠 팝업의 기본 숫자/time 아이콘이 다른 필드와 다름 | 기존 시간 선택 모달로 통일 |
| 10월 중순 | 네온 연출을 상단 체크리스트 완료율에 잘못 적용 | 상단 달성률은 절제된 정보 표시; 연출은 **저장/로딩 상태** 전용 |
| 10월 중순 | `~` 표시가 마이너스처럼 보임, 숫자 안 읽힘 | 기호 제거. 저장 상태 숫자 스타일 여러 차례 수정 |
| 10월 중순 | 퍼센트 배경 네모 불필요, 저장 완료 체크가 촌스러움 | 박스 없이 숫자/진행 막대와 **SVG 완료 체크** |
| 10월 중순 | 탭 전환 시 고정 헤더 높이 출렁임 | 체크리스트 완료율이 보이지 않아도 높이 예약, 모든 탭에서 헤더 높이 고정 |
| **2026-10-21** | 아침 실사용에서 연속 체크 불편, 저장이 체크마다 시작, 프로그래스 과다 | DOM 부분 업데이트, 로컬 즉시 저장, 마지막 체크 2.5초 후 묶음 서버 저장; 저장 표시를 `연결됨` 옆 미니 UI로 이동 |
| **2026-10-21** | 저장 퍼센트·진행선 너무 멀고 연결됨 배지와 붙음, 저장 중인지 인식 어려움 | **박스 없이** 위에는 깜박이는 상태 점+`저장 중` 레이블, 아래에는 짧은 막대+붙어 있는 진한 색 퍼센트, 연결 배지와 분리 |

## 10. 반드시 점검해야 할 현재 제한·리스크

1. **가장 중요한 데이터 리스크:** `saveAppData`는 revision 충돌 검사가 없는 전체 JSON 저장이다. 두 기기가 동시에 오프라인/온라인 변경하는 시나리오의 동시성 안정성이 미완성. 백엔드에서 `updatedAt` 비교·LockService 또는 필드별 병합을 검토하되 **기존 사용자 데이터 손실 없는 마이그레이션**으로 구현해야 한다.
2. **Apps Script 최신 배포 확인 필요:** `apps-script/Code.gs` 저장소 코드는 2차 낮잠 지원. 실제 사용자의 Apps Script 실행 코드가 최신인지 별도 확인 필요. `getSleepMonth`의 `nap2Supported`/`schemaVersion`을 확인하라.
3. **오프라인 UX:** 최초 기기에는 캐시가 없을 수 있음. 기기에만 미동기화 기록이 있으면 로컬 저장소 청소/휴대폰 초기화/브라우저 사이트 데이터 삭제 시 소실될 수 있으므로 보호해야 한다.
4. **로컬 캐시 충돌/저장 큐:** `checklistDirty`, `checklistVersion`, `checklistSaving`, `checklistSaveQueued`, `sleepPending`, `expectedValue` 로직을 수정할 때 연속 입력·서버 지연·오프라인·기기 전환을 테스트할 것.
5. **공개 API 보안:** Pages 리포지토리 공개 + Apps Script URL 공개 + execute-as-owner / 누구나 접근 권한 가능성. Origin 검사 자체는 공격자를 인증하지 못한다. 개인정보/쓰기권한 보호는 별도의 인증 설계를 필요로 한다.
6. **CSS 누적 오버라이드:** `design.css` 하단에 스타일 진화 과정의 강한 `!important` 규칙이 다수. 리팩터링 전 실제 사용 중 선택자와 효과를 검사해 충돌을 줄일 것.
7. **프로세스 완료 퍼센트의 의미:** 현재 서버 처리에 실제 % API 없음. 화면 5~92%는 추정·애니메이션, **100%만 서버 성공**. 새로운 작업 상태가 바뀌는 경우 오래된 타이머가 다음 UI를 지우는지 테스트.
8. **수면 점수는 비진단 지표:** 임상적으로 검증되지 않은 가중치의 과학적 정확성을 과장하면 안 된다. 사용자는 복합적·정교한 평가를 선호하나 불확실성을 명확히 전달할 것.
9. **기술부채:** 기존 `README.md`의 일부 2차 낮잠 설명(행 확장·추가 버튼)이 최신 작은 `[+]` 팝업 UX와 다를 수 있다. 다음 문서·기능 수정 시 README도 정합성을 유지.
10. **백엔드 메서드 `resetServerData` 경고:** 테스트/복구 이유로 실 DB에서 호출하면 사용자 체크리스트 전체 초기화 위험. 테스트는 스텁·샌드박스 또는 별도 테스트 데이터로만 한다.
11. **외부 링크와 타임존:** 날짜는 한국 로컬 날짜 기준이고 코드 일부는 Date 변환을 포함한다. UTC 자정 경계로 날짜가 밀리지 않도록 주의.

## 11. 개발/검증 체크리스트

### 작업 시작
- [ ] 최신 `main` 파일, 이 MD, README, workflow 확인.
- [ ] 요청사항이 수정할 UI/데이터/API 범위와 제약인지 구분.
- [ ] 데이터 보호·마이그레이션/기존 사용 데이터 영향 파악.
- [ ] 가능하면 작은 변경 단위로 구현. 기존 탭·저장 기능 회귀 방지.

### 코드 검증
- [ ] HTML inline JavaScript 문법 오류 없음.
- [ ] 모바일 320/360/390px + 태블릿 768px에서 **가로 넘침, 글자 잘림, 입력창 깨짐 없음**.
- [ ] 얼집·수면·외출·매일·주말·설정 모두 **상단 헤더 높이 동일**.
- [ ] 체크리스트 빠른 연속 체크: 전체 DOM 교체 없음, 체크+카운터 즉시 변경.
- [ ] 연속 체크 후 서버 저장 호출 적절히 묶이는지 확인(코드상 idle 2000ms).
- [ ] 서버 저장 중 추가 체크→최종 스냅샷 유실 없이 후속 저장.
- [ ] 우측 상단: 연결됨 배지 위치 고정, 별도 박스 없이 상태 점/문구+막대/퍼센트, 완료 체크가 숫자 자리에서 등장, 좁은 모바일에서도 겹침 없음.
- [ ] 수면 1차 낮잠 가로 입력, 2차는 `[+]` 팝업, 행 높이 유지, 시간 선택 창 일관성.
- [ ] 수면 미기록/부분 기록/완료 점수, 세부 계산, 연령별 권고, 현지 날짜 검증.
- [ ] 수면 API 충돌·기기 임시 기록·2차 낮잠 구버전 서버 대응.
- [ ] 민감한 실사용 데이터/키가 GitHub 커밋이나 테스트 파일에 포함되지 않음.

### 배포·인수인계
- [ ] GitHub `main`에 실제 파일 수정 커밋.
- [ ] CSS/JS 캐시 무효화 처리.
- [ ] 최종 GitHub Pages Actions 실행의 `head_sha`와 `conclusion=success` 검증.
- [ ] **이 MD의 결정 이력·동작 스펙·위험·변경 로그 갱신**, 필요시 README.
- [ ] Apps Script 변경이 필요했다면 별도 배포 필요 여부와 완료 여부를 명시.
- [ ] 사용자에게 변경·검증·배포 상태를 간결하게 보고.

## 12. 다음 세션에 전달할 작업 지침 템플릿

> `YUHA-CARE`의 작업을 이어서 진행합니다. GitHub `hossea123456789-design/YUHA-CARE` `main`의 `YUHA_CARE_HANDOFF.md`와 `README.md`, 최신 관련 소스를 먼저 읽으세요. 기존 Google Sheets 사용자 데이터는 유지하고 GitHub 코드 직접 수정 후 GitHub Pages 배포 성공을 확인하세요. **이번 요청 내용과 구현 결과를 `YUHA_CARE_HANDOFF.md`에 상세히 추가/수정**하고, 변경 이력도 남겨 주세요. Apps Script Code.gs 변경 시 GitHub에 커밋하는 것과 실제 Apps Script 배포는 별개로 구분해 주세요.

## 13. 상세 변경 로그 (이후 모든 작업마다 추가)

| 날짜(KST) | 변경/판단 | 파일 | 검증/상태 |
| --- | --- | --- | --- |
| 2026-10-20 이전~20 | GitHub Pages 이전, `Code.gs` 자체 HTML 브리지, 기기별 URL 입력 제거, 모바일 viewport | `index.html` / `bridge-client.js` / `config.js` / `Code.gs` | GitHub 커밋 및 Pages Actions 기록 확인 |
| 2026-10-20 | 캐시 우선 렌더, 수면 기록 UI/점수, CSS 전체 리디자인, 2차 낮잠 서버 필드 추가 | `index.html` / `design.css` / `Code.gs` | 코드·Pages 반영. Apps Script 실제 재배포 여부 별도 |
| 2026-10-20 | 2차 낮잠 펼침 행을 제거하고 작은 `[+]` 팝업, 공통 시간 선택, 행 높이 유지 | `index.html` / `design.css` | 모바일 UI 동작 테스트 이력 |
| 2026-10-20 | 체크리스트 탭별 완료율, 고정 헤더, 저장 완료 SVG 체크, 프로그래스바의 기호·색·위치 반복 수정 | `index.html` / `design.css` | GitHub Pages 배포 기록 |
| 2026-10-21 | 체크 이벤트 전체 DOM 재생성 제거, 마지막 체크 후 `2000ms` 묶음 저장, 우측 상단 초소형 저장 진행 표시 | `index.html` / `design.css` | 코드/Actions 배포 완료 |
| **2026-10-21** | **상단 미니 진행 막대와 % 간격 축소, 연결됨과 시각적 분리, 텍스트+맥동 점으로 로딩 인지 개선 (프레임 없는 2단 형태)** | `index.html` / `design.css` | 최신 CSS 캐시 버전 반영, Actions 배포 확인 대상 |
| **2026-10-21** | **통합 인수인계 `YUHA_CARE_HANDOFF.md` 신규 작성, 변경 시 문서 동시 갱신 운영 규칙 수립** | **`YUHA_CARE_HANDOFF.md`, `README.md`** | GitHub 커밋/배포 후 SHA·상태 확인 |

### 앞으로 변경 로그 작성법
- `YYYY-MM-DD HH:mm KST`, 요청의 실제 원문 요지, 사용자 불편/원인, UX 결정, 구현 함수/파일, 캐시/시트/API 영향, QA, 커밋 SHA, Pages run URL, Apps Script 배포 확인 여부를 각 작업마다 기록한다.
- **기존 내용을 삭제하는 식의 요약이 아니라** 누적된 판단 배경을 보존하며, 현재 스펙과 중복되거나 충돌하는 오래된 설명은 새 구현 기준으로 명시적으로 정정한다.
- 다른 세션 작업에서도 이 문서를 같은 이름으로 업데이트해야 인수인계가 이어진다.


## 14. 2026-10-21 최신 배포 파일로 실시한 반응형 UI QA 기록

> **이 항목은 실제 Chrome/Chromium의 로컬 테스트 화면에 바인딩한 샘플 체크리스트 데이터로 재현한 결과**다. 실사용 Google Sheets에 쓰거나 공개 Apps Script 웹앱의 응답을 검증한 것이 아니다.

- QA 대상: GitHub Pages Actions 실행 **39508566917**의 정적 산출물(`index.html` + `design.css` + 공통 설정/통신 JS). 로컬 테스트 브라우저는 외부 네트워크 접속을 제한하므로, HTML/CSS를 같은 문서에 합치고 `localStorage`·백엔드 호출에 **비파괴 mock**을 적용하여 화면을 렌더했다.
- QA 툴: headless Chromium + Playwright; 검증 뷰포트 320×780, 360×780, 390×780, 768×780 CSS px.
- 동작: `setProgressVisual("체크리스트 저장 중","busy",68)`로 진행 중 UI를 강제하고, 진행 텍스트 `저장 중` / 퍼센트 `68%` / 바·숫자·연결 배지의 좌표를 측정.
- **320px:** 진행선 폭 42px, 퍼센트 29px, 바-숫자 간격 3px, 숫자-연결 배지 7px, 가로 overflow 0.
- **360/390px:** 진행선 폭 45px, 퍼센트 29px, 간격 각각 3px / 9px, 가로 overflow 0.
- **768px:** 진행선 폭 50px, 퍼센트 31px, 간격 각각 3px / 10px, 가로 overflow 0.
- 상단 헤더 높이는 320px에서 약 170px, 360/390px에서 약 172px, 768px에서 약 182px. 모든 테스트 폭에서 JavaScript `pageerror` 0건.
- 저장 표시에는 별도 네모 박스가 없고, 위쪽 문구와 펄스 점 + 아래쪽 짧은 막대/숫자 구조를 유지한다. 완료 시 숫자 슬롯의 SVG 체크로 교체하는 것은 현행 DOM/CSS로 구현되어 있다.
- **검증 한계:** 연결 배지는 로컬 mock 환경에서 `연결 중`으로 렌더될 수 있다. 실제 원격 Apps Script 연결/Google Sheets 쓰기, 2기기 충돌, 수면 계산의 의학적 타당성은 이 시각 검증 범위 밖이다. 이 구분을 유지해야 한다.

### 2026-10-21 작업 마감 상태
- UI 최신 소스 반영: `index.html`의 `design.css?v=20261021-inline-sync3`, `design.css`의 활성 상태 문구/펄스 및 막대·퍼센트 정렬.
- 세션 재개 문서: `YUHA_CARE_HANDOFF.md` 신규 작성 및 README 첫머리 링크.
- **이후 모든 구현 변경 시 이 파일의 `13. 상세 변경 로그` 및 현재 규칙을 반드시 함께 갱신한다.** GitHub Pages Actions 자동 배포 결과는 해당 변경의 최신 commit SHA로 확인한다.


## 15. 2026-10-21 수면 연구 검토: 늦은 입실·입면 자체 감점 여부

### 결정
- **늦은 입실 또는 늦은 실제 입면의 절대 시각에 별도 점수 감점을 적용하지 않는다.**
- `getSleepQuality(dateKey)`는 종전대로 **24시간 총수면 시간, 밤잠 길이, 입실→잠듦 지연, 최근 7일 규칙성, 낮잠/각성 간격**을 점수화한다. 실제 입면의 절대 시각은 규칙성 계산에는 사용하지만 "22시 이후면 -X점"과 같은 별도 기준은 없다.
- 이유: AASM 1~2세 권고는 하루 총수면 11~14시간을 제시하지만 보편적으로 검증된 절대 취침 시각별 감점 공식을 제공하지 않는다. 늦은 입면과 발달 지표의 연관성을 보고한 관찰연구가 있지만 인과·개인별 감점량으로 해석할 수 없다. 수면량/규칙성 등 다른 항목과 **중복 감점**하는 것도 문제.
- 대신 **날짜별 히트맵 상세 → 점수 계산 근거** 안에 전날 침대 입실 시각과 실제 입면 시각을 설명한다. 12~35개월의 **실제 입면이 밤 22:00~03:59**라면 "늦은 입면 참고 (추가 감점 없음)" 메시지와 연구 한계를 보여준다. **22:00은 의학적 절단점/위험 진단이 아니라 문헌상 관찰연구 맥락 표시를 위한 참고선이다.**
- 배점과 가중치 또는 DB 구조는 변경하지 않았으므로 Apps Script/Google Sheets 마이그레이션 없음.
- 구현: `index.html`의 `drawSleepCalendar()`의 `nightTimingText`, `design.css`의 `.sleep-clock-context`. 문구 추가에 따라 히트맵 점수에는 변함이 없는지 회귀 확인.
- 참고: https://pmc.ncbi.nlm.nih.gov/articles/PMC4877308/ · https://pubmed.ncbi.nlm.nih.gov/26602742/ (URL-논문 일치와 발행 서지정보는 추후 별도 확인 권장).

## 16. 2026-10-21 체크 입력·데이터 보존과 헤더 정렬 재검토

### 문제와 원인 후보
- 사용자 실사용에서 빠르게 항목을 계속 체크하다가 갑자기 추가 체크가 먹지 않거나 반응이 끊기는 증상 보고.
- 소스 검토 결과 **가능한 원인 후보**: 체크리스트 서버 응답 후 불필요한 전체 `render()`, 롱프레스 드래그의 잔여 `dragState`·pointercapture, 오래된 저장 실패에 대한 자동 재시도 부재, `localStorage` 실패를 무시하면서도 기기 저장 완료 문구 표시, 서버 충돌 시 동기식 `window.confirm`.
- **실사용 이벤트 로그가 없어 정확한 단일 원인 확정은 불가능.** 아래 항목을 방어적으로 보완. 서버 충돌 `confirm`는 현재 남아 있으므로 향후 비차단 충돌 UI로 바꿀 후보.

### 저장 설계: 단순 3초 idle 변경을 보류한 근거
- 사용자가 **마지막 조작 3초 후 저장이 유실 가능성을 키우는지** 질문. 값만 3초로 늘리면 서버 반영이 지연되고 기기 저장 실패·모바일 브라우저 종료에서 취약하므로 이를 보류.
- **최종 구현값: `CHECKLIST_SAVE_IDLE_MS = 2000`, 즉 마지막 체크/터치/롱프레스 상호작용이 끝난 뒤 2초의 조용한 구간을 기다려 서버 저장.** 체크 결과와 기기 `localStorage`는 클릭 이벤트에서 **동기적으로 즉시 갱신**.
- `checklistActivePointers`, `checklistLastInteractionAt`로 `.check-list`에서 시작한 포인터 다운/업/취소를 추적. 손가락을 대고 있거나 `dragState`가 남아 있으면 `saveNow()`를 지연. 단순히 마지막 `change` 이벤트만 보는 것보다 사용자 터치 유휴를 정확히 반영.
- `saveClientCache()`가 성공/실패 boolean을 반환. 실패 시 `console.error`와 UI 오류 상태로 안내. 이전처럼 저장 실패를 조용히 무시하고 "기기 저장 완료"라고 주장하지 않음.
- 서버 저장 실패 시 `checklistDirty=true`로 유지, 기기 상태 재저장, **5초→10초→20초→40초→60초 상한 지수 백오프 재시도**. 오프라인이면 중단 후 `online` 재조회·복구.
- `visibilitychange` hidden, `pagehide`에서 dirty 상태 재저장; 브라우저 복귀 시 타이머 재예약. **브라우저 종료 직전의 원격 쓰기를 성공한 것으로 가정하지 않는다.** 기기 사이트 데이터 삭제나 브라우저 저장 권한 차단이 있으면 완전한 유실 방지를 보장할 수 없다는 제한은 남는다.
- 서버 저장 중 변경되면 `checklistVersion` / `checklistSaveQueued`를 통해 기존 요청의 스냅샷과 새로운 변경을 구분하고 추가 저장을 유휴 시간 이후 실행.
- 서버 재조회가 **이미 캐시와 동일한 `updatedAt`을 반환**한 경우 불필요하게 전체 체크리스트 DOM을 다시 생성하지 않아 터치 연속성을 보존.
- 롱프레스 드래그의 시작 대상에서 체크박스/수정·삭제 버튼 제외, `pointerup`/`pointercancel`/`lostpointercapture` 정리, 15초 watchdog으로 붙잡힌 드래그 취소.
- `loadFromServer` 요청 중복 방지 플래그 `checklistLoading` 추가; 반환 실패/네트워크 장애에서는 dirty 변경이 있다면 재시도.

### 상단 프로그래스바와 연결됨 정렬
- 박스 없이 우측 상단에 mini sync를 표시하는 기존 방침 유지.
- **동일한 세로 기준선:** 진행 막대, 퍼센트(완료 시 SVG 체크), 우측 `연결됨` 배지의 텍스트 중심을 맞추기 위해 `.app-progress-top`을 고정 헤더 안에서 `top:8px; height:17px`에 배치. `.app-progress-activity`의 작은 "저장 중" 텍스트와 점은 그 위에 독립 배치하되 동기화 막대의 중심 정렬을 밀어내지 않는다.
- UI 위치/간격은 `design.css` 맨 아래의 최신 `header .header-status-group ...` 규칙을 우선 참조. CSS 스타일 파일이 여러 번 오버라이드되므로 작업 시 뒤쪽부터 읽고 확인.
- 수면 점수 참고 시각 변경과 체크리스트 저장 변경 모두 **프런트엔드 전용**. `apps-script/Code.gs` 업데이트·배포 필요 없음.

### 테스트/한계
- `index.html` inline script 문법 확인 후 GitHub `main` 커밋.
- 실사용 원격 Google Sheets의 다기기 동시 쓰기는 **서버 revision compare-and-swap 부재**로 완벽히 보호하지 못함. 추후 별도 변경/배포가 필요하다.
- Android 일부 브라우저에서 `localStorage` 사용 제한/사이트 데이터 삭제 시 기기 캐시가 보존되지 않을 수 있으므로, 저장 실패 노출과 서버 재시도는 필수.
- 다음 작업에서는 실제 터치 자동화로 체크 10~20회 연속 실행, 2초 idle 확인, 서버 응답 지연·에러·오프라인 복귀, 상단 정렬 실측을 반복한다.

### 2026-10-21 변경 기록
- 늦은 입실/실제 입면 절대 시각은 수면 점수 추가 감점하지 않음. 날짜별 참고 설명 UI만 추가.
- 사용자 3초 우려 수용: idle 2초로 조정, 기기 캐시 실패 감지, 지수 백오프 서버 재시도, 포인터 터치 종료시각 추적, 드래그 잔류 복구, 동일 서버 스냅샷 불필요한 재렌더 방지.
- 연결됨과 미니 진행 바/퍼센트가 같은 수평 기준선에 보이도록 CSS 교정.
- 후속 수정에서도 이 MD를 실제 코드와 함께 갱신해야 함.



### 2026-10-21 최종 테스트 추가 기록 — 저장 위험도 확인

- 대상: GitHub Pages 정적 산출물 실행 39511266003 (index.html + design.css + mock API), viewport 320 / 360 / 390 / 768 CSS px. 테스트는 실제 Google Sheets에 쓰지 않고 로컬 mock 데이터로 수행.
- 저장 코드 결정: **3초 대기 연장 제안은 보류하고, 마지막 체크·포인터 종료 후 2초로 확정**. 즉시 로컬 캐시 저장과 실패 감지 및 자동 재시도로 원격 전송 지연에 따른 데이터 유실 위험을 줄이되, 브라우저 사이트 데이터 삭제·저장소 접근 실패·다중 기기 동시 수정은 여전히 별도 위험임을 명시.
- 저장 상태 머신 단위 모의 테스트: 빠른 3회 체크(0/0.4/0.8초)는 **2.8초에 서버 쓰기 1회**. 이전까지 쓰기 0회. 서버 저장 중 추가 체크를 기록해 두었다가 idle 충족 후 후속 서버 쓰기. 서버 실패 후 5초 재시도, 이후 dirty=false/버전 최신 상태 확인. 기기 저장 실패(Quota error)에서 경고 상태 표시 확인.
- Chromium 실제 화면 테스트: 각 폭에서 **포인터 기반 체크 8건 반영**, DOM node identity 유지, 체크 시 서버 즉시 쓰기 0건, 일정 시간 후 묶음 쓰기 시작. 처리 중 추가 체크도 가능. 가로 overflow 0, `pageerror` 0건.
- 헤더 좌표 실측: **막대 중심·퍼센트 중심·연결됨 배지 중심의 세로 좌표 차이 모두 0px** (320px → y=34px, 360/390px → y=35px, 768px → y=40px). 막대·숫자 사이 여백은 약 3px.
- 경고: 이 검증은 **UI 정렬과 mock 서버 동작** 검증이다. 실제 Apps Script 연결/Google Sheets 충돌의 무손실을 실증한 것이 아니며, **CHECKLIST_DB의 전체 JSON 쓰기 방식에는 동시 수정 충돌 위험이 남는다**.
- 문서에 기록된 현행 CSS 캐시 버전: `design.css?v=20261021-safesync-bedtime4`. 페이지의 정적 파일에는 최신 완료된 mock 테스트 코드만 배포; 테스트 데이터는 GitHub에 포함하지 않음.


## 17. 2026-10-21 — 아내 회복 (Wife Mental Recovery) 전용 탭

### 변경 목적
- 사용자가 상세히 제시한 **육아·직장·가사·가족 관계 소진/회복 추적 사양**을 독립 탭으로 구현.
- 본인의 자기기록에 의한 변화/지속기간 관찰 도구. **배우자 평가·육아능력 평가·심리질환 진단 도구가 아님**.
- 기존 유하 수면 히트맵의 **월간 7열 날짜 달력, 좌상단 작은 날짜, 중앙 점수, 날짜 선택, 카드/팔레트 체계** 재활용.
- 새 개인정보(정서·몸 상태·가족 분담 메모)를 체크리스트 및 수면 DB와 완전히 분리한다.

### 추가/변경 파일
| 파일 | 처리 |
| --- | --- |
| `mental.js` | 7개 항목 기록, 선택 Context, 분석/추세/점수, 월·주간 히트맵, PIN UI, 로컬 저장/옵션 서버 동기화 |
| `mental.css` | 수면 앱 기존 색상/카드/달력 계열을 이어받은 민감기록 전용 스타일 |
| `index.html` | 탭 순서에 `mental` 추가, 새 파일 참조, 헤더 높이 유지, 이동 시 잠금, 탭 별 렌더링 |
| `bridge-client.js` | `getMentalMonth`, `syncMentalEntry` 메서드 허용 |
| `apps-script/Code.gs` | 격리된 `MENTAL_LOG` 서버 DB API 2종, 날짜별 optimistic locking, 비공개 접근 암호 검사 |
| `.github/workflows/pages.yml` | 공개 배포 artifact에 `mental.js`/`mental.css` 포함 |
| `WIFE_MENTAL_RECOVERY_SPEC.md` | 전체 기능·점수 공식·UX·보안·데이터·테스트 인수인계 (필수 참고) |

### 핵심 UX
- 아내 회복 탭은 **사용자 요청의 4자리 PIN 간편 잠금**을 사용하며 탭을 벗어나면 다시 잠긴다. PIN 실제 문자열을 공개 인수인계 문서·설정 파일에 기록하지 않는다. 구현 `mental.js` 내 저장된 PIN **SHA-256 해시**는 진짜 비밀키가 아님.
- **PIN 잠금은 로컬 기록 암호화가 아니다.** `localStorage`는 암호화되지 않으며 본인 동의 없는 화면 공유와 기록 열람을 피해야 한다.
- 초기 화면: 4개 요약 카드(오늘 상태, **가중 회복**, 7일 평균, 전주 대비) + 7일 평균의 CONTROL/REST/SELF 3가지 핵심 지표.
- 1차 히트맵: 기존 수면 달력과 유사한 월별 0~100점 표시/색상. 2차: **7개 개별 지표+TOTAL × 월~일** 주간 미니 히트맵.
- 날짜를 누르면 당일 기록, 7개 질문은 **5단계 버튼을 이용해 빠른 선택** (필요할 때만 ±0.5점), Context·개인시간·기본욕구·메모는 접힌 영역에서 선택.
- 주간 요약·추세·원인 Context, 회복 경고 및 긍정 신호를 중립적인 언어로 제공. 월간 점수/회복 핵심/에너지-멘탈 그래프 제공.
- 미기록일 점수 0 금지, 일부 입력일 미평가. 평가를 위한 기록일이 부족하면 오판 대신 **분석 보류**.

### 점수 공식
- 일일 멘탈(0~10): `(ENERGY+CONTROL+CAPACITY+TOLERANCE+REST+SELF_ACTION+SELF)/7`.
- 가중 회복(0~10): `CONTROL×.30+REST×.25+SELF×.25+ENERGY×.10+TOLERANCE×.10`.
- 예시 [3,2,4,3,4,2,3] → **Mental 3.0점**, **Recovery 2.95점** (컴포넌트 단위 테스트 확인).
- 빠른 버튼 [2,4,5.5,7,9]에 ±0.5점 조정. 전체 7항목 입력 시에만 총점·가중점수를 계산.
- 7일 현재·지난주 비교는 각 주 완료 4일 이상 있을 때만, 14일 평균과 연속 경고는 충분한 기록이 있을 때만.
- 지속 하락, 통제감/에너지/자기상실, 충분한 개인시간에도 낮은 REST, 기본욕구 지연 경고; **긍정 회복 추세도 표시**. 절대점수 기준은 사용자 맞춤형 참고값이지 임상진단 도구가 아니다.
- 상세 계산·경고·메시지 규칙은 `WIFE_MENTAL_RECOVERY_SPEC.md`에 정리.

### 저장/비공개 접근
- 기기 로컬: `yuha_mental_recovery_local_v1` 및 `yuha_mental_recovery_pending_v1`. **수정 즉시 기기에 저장**. 기기 사이트 데이터 삭제 시 복구 불가 위험 안내.
- 서버: 기존 Google Sheets에 `MENTAL_LOG` 별도 시트. A=날짜, B=JSON, C=수정시간. 기존 `CHECKLIST_DB`, `SLEEP_LOG`, `APP_SETTINGS` 값이나 수식은 변경하지 않음.
- 서버 연동은 **추가 설정을 하지 않는 기본 상태에서는 비활성화**. Apps Script Script Properties에 `YUHA_MENTAL_ACCESS_KEY`라는 12자 이상 난수형 암호를 **비공개로 설정**하고 실제 최신 `Code.gs` 재배포해야만 월별 조회와 저장을 허용한다.
- 해당 서버 암호는 사용자 요청의 4자리 UI PIN과 **별개**이며 GitHub 코드, 메모리 저장 요청, 프런트엔드 config.js에 포함하지 않는다.
- 날짜 단위 optimistic concurrency(`expectedRevision`)와 LockService. 서버 충돌 시 원본을 임의로 덮지 않고 로컬 기록은 보존. 추가 충돌 선택 UI 정교화는 후속 검토 대상.
- **GitHub Pages 배포만으로 새로운 Apps Script 메서드가 라이브 서버에서 사용 가능하진 않음.** 도구로 직접 Apps Script 버전 업데이트를 완료했다는 근거가 없다면 다기기 동기화는 **미활성**으로 정확히 보고한다.

### 인수인계/보안 제약
- 4자리 PIN은 브라우저에서 해시 검증하므로 **저항력이 약한 간편 잠금이며 공격 방어/암호화 수단이 아님**. 인증이 필요한 다기기 데이터 접근은 서버 암호로 별도 제어.
- 본인이 원하지 않는 상태로 기록을 강요하거나, 기록을 남편·가족이 자동으로 볼 수 있게 하는 기능을 기본 활성화하지 않는다.
- 누락된 날 알림·감점·"회복 완료" 표현, 감정/모성애의 의학적 판정 금지.
- Apps Script 접근 키 관리 기능은 배포·계정 권한·Script Properties 등 사용자 승인 작업이 필요할 수 있으며 실제 완료 여부는 별도 확인.
- **앞으로 이 기능을 수정할 때는 `YUHA_CARE_HANDOFF.md`와 `WIFE_MENTAL_RECOVERY_SPEC.md` 두 문서를 반드시 함께 갱신**한다.

### 실행 테스트(프로젝트 소스 수준)
- `mental.js`, `bridge-client.js`, `apps-script/Code.gs`, HTML inline script의 JavaScript 구문 검사 통과.
- Mental 3.0 / Recovery 2.95 / 전체 만점 10 / 미입력 미집계 / 주간 월요일~일요일 처리 단위 확인.
- 브라우저 모바일 실제 시각, PIN 해제·재잠금·입력·서버 오류에 대한 구체적인 동작 검증은 Pages 배포 후 별도로 기록(검증되지 않았다면 완료 주장하지 않음).

## 18. 2026-10-21 — 아내 회복 잠금 오류 긴급 수정 및 자동 입력 UX

### 실사용 오류와 재현
- 사용자 삼성 모바일 브라우저 스크린샷: GitHub Pages의 **HTTPS 자물쇠가 확인**됨에도 PIN 제출 시 **“안전 연결이 필요한 기능입니다. HTTPS로 접속해 주세요.”**라는 안내가 표시되고 탭이 열리지 않음.
- 기존 `mental.js`의 `bindLock()`에는 PIN 해시 계산부터 `hydrate();render();`까지 하나의 `try/catch`가 있었고, 모든 예외를 HTTPS 오류로 오분류했음.
- 헤드리스 Chromium 실측으로 원인을 특정: **기록이 없는 주간 히트맵 `weeklyMatrix()`에서 `metric?.mental`이 undefined이고 `fixed()`가 숫자로 가정하여 `undefined.toFixed()` 호출**. 실제 런타임 오류가 잠금 해제 실패로 위장된 것.
- 별도로 모바일 일부 브라우저의 `crypto.subtle`/TextEncoder API 가용성 문제가 있을 수 있어 해시 검증 보조 로직도 추가. PIN 원본이나 평문 서버 인증값을 새로 노출하지 않음.

### 적용한 수정
1. `mental.js`: `fixed()`/ `level()`이 null/undefined/NaN을 ‘미기록’으로 안전하게 처리. `weeklyMatrix()`, `refreshOverview()`도 미기록 총점 null로 통일. 빈 히트맵에서 잠금 해제 후 렌더 실패 방지.
2. `mental.js`: SHA-256 검증은 브라우저 `crypto.subtle`이 가능하면 사용하고, API가 없거나 실패할 때에는 순수 JavaScript SHA-256 계산으로 안전하게 대체. ASCII 숫자 PIN이라 TextEncoder도 필요하지 않음. 비밀번호가 잘못됐을 때만 ‘비밀번호가 다릅니다.’ 메시지를 보이며, 다른 오류는 실제 잠금 해제 오류로 안내.
3. `mental.js`: 새 탭에 진입하면 **3×4 숫자패드가 즉시 렌더**. 숫자 4자리 입력 즉시 `verify()` 실행. 별도 ‘열기/완료’ 클릭 불필요. 지우기/⌫ 버튼과 5회 실패 시 30초 재입력 제한 유지. 다른 탭 이동 시 잠금 유지.
4. `mental.css`: 기존 Sleep 카드·색상 시스템에 맞춘 컴팩트 숫자패드, 45~49px 터치 목표, 모바일 320px 반응형.
5. `index.html`: `mental.js?v=20261021-pinpadfix3`, `mental.css?v=20261021-pinpadfix3`으로 캐시 갱신.
6. `WIFE_MENTAL_RECOVERY_SPEC.md`: 원인·결정·회귀 테스트를 부록으로 누적.

### 검증 근거
- 순수 JS SHA-256: 기존 설정 PIN의 다이제스트·표준 `abc`·빈 문자열 벡터 비교 **3개 PASS**.
- GitHub Pages 빌드 산출물 복사본으로 만든 **실제 Chromium DOM/UI 테스트** (서버 연결은 별도 mock, 실제 Google Sheets 데이터 변경 없음), 320/360/390/768px: 숫자패드 렌더, `crypto.subtle` 없는 환경에서 **4자리 자동 잠금 해제**, 회복 대시보드 표시, 탭 이동 후 재잠금, 화면 가로 넘침 0px, JavaScript 오류 0개.
- 390px 추가 테스트: 3자리까지는 잠김, 잘못된 4자리 오류 메시지, 정상 PIN 자동 통과, 7개 지표 5.5점 입력 후 일일 평균 5.5·달력 55점, 로컬 저장 후 탭 이탈·재진입 시 값 복원 **PASS**.
- 실제 삼성 휴대폰 물리기기/실 Apps Script 서버 재배포·민감 DB에 대한 원격 쓰기는 테스트하지 않음. 이번 잠금 UX 변경만을 위해 Apps Script를 다시 배포할 필요는 없음.

### 지속 규칙
- `mental.js`의 잠금 예외를 광범위한 HTTPS 안내로 덮지 말 것. **PIN 검증·해시 API 오류·잠금 후 대시보드 렌더 오류를 분리**해서 처리해야 디버깅 가능.
- 회복 히트맵은 미기록일을 0으로 계산하지 않고 null 처리하는 기준을 유지할 것.
- 사용자 요청에 따라 PIN은 화면 열람용 간편 잠금이지만 **브라우저 localStorage는 암호화되지 않음**. 민감 내용의 다기기 동기화 활성화 여부와 별도 서버 비공개 암호 정책을 혼동하지 말 것.
- 다음 변경 시 `YUHA_CARE_HANDOFF.md`와 `WIFE_MENTAL_RECOVERY_SPEC.md`를 함께 갱신하고 GitHub Pages 최종 배포 SHA를 확인할 것.

## 19. 2026-10-21 — 회복 지표 점수 재탭으로 취소

### 요청 및 UX 결정
- 사용자: 아내 회복 탭에서 지표의 빠른 점수를 한 번 누른 뒤 취소하려는데 취소 방법이 없음.
- 결정: **동일한 빠른 선택 점수를 다시 누르면 선택 해제(`null`, 미입력)**, 다른 점수를 누르면 변경. 0점을 포함한 실제 수치와 미기록은 구별.
- 점수 입력부 안내 문구에 '같은 점수를 다시 누르면 선택이 취소됩니다' 추가. 별도 버튼이나 레이아웃 변경 없음.

### 구현·영향
- `mental.js`의 `[data-mental-score]` 이벤트에서 `item.scores[field]===val ? null : val` 적용. 기존 `changes()` 및 `refreshScores()` 호출을 그대로 사용하므로 `localStorage` 저장, 선택 스타일/접근성 상태, 입력 완료 개수, 주간 매트릭스·월간 히트맵·전체 평균, 서버 연결 시 동기화 대기는 기존 흐름대로 갱신.
- `index.html`의 `mental.js` 참조를 `?v=20261021-score-toggle1`로 변경하여 기존 모바일 캐시 무효화. `mental.css`와 Apps Script 코드는 변경하지 않음. PIN UX·체크리스트·수면 기록 동작은 변경하지 않음.

### 검증 및 남은 점검
- 동작 규칙 검사: 미입력→선택, 선택→미입력, 다른 값 교체, 0점→미입력, 미세조정 값→빠른 선택 값, 최대 점수 해제 총 6가지 시나리오 PASS.
- 앱 실기기에서 같은 항목을 연속 탭해 선택 해제/재선택하고, 합계·히트맵 및 재진입 저장 복원을 확인하는 UI 회귀 점검은 별도. 실제 Google Sheets 데이터는 테스트로 수정하지 않음.
- GitHub Actions 배포 결과 확인이 필요함.

## 20. 2026-10-21 — 아내 회복 Google Sheets 동기화 준비

### 사용자 요청과 실제 상태
- 사용자는 '이 기기에만 저장 중' 문구를 보고 다른 기기와 동기화되지 않는 상태를 지적, 다기기 동기화를 요청.
- 연결된 원본 Google Sheets '유하 육아 도구 모음'에는 `CHECKLIST_DB`, `SLEEP_LOG`, `APP_SETTINGS`만 존재했고 **`MENTAL_LOG` 시트가 없었음**. 소유자 단독 권한(조회 당시 `shared=false`)을 확인.
- 동일 원본 문서에 `MENTAL_LOG`(sheetId 2026102103) 신규 생성. A1:C1 헤더 ['기준일', '비공개 회복 기록 JSON', '최종 수정'], A열 텍스트 형식, 첫 행 고정, A/B/C 폭 130/500/220. 기존 탭 내용/수식 변경 없음. 신규 시트는 헤더만 존재하는 것 확인.

### GitHub 프런트엔드 수정
- `mental.js`가 **서버 인증 성공 후** 강한 접근 암호를 브라우저 `sessionStorage`에만 보유. 탭 잠금 후 다시 PIN 해제 시 암호를 읽어 서버 연결 자동 복원. 브라우저 탭 종료 시 인증 세션 종료, 비공개 연결 끊기는 저장된 세션 암호 제거. 영구 localStorage에 서버 비밀번호 저장하지 않음.
- 달력에서 과거/다른 월 선택 시 기존 2개월만 조회하던 제한 수정. 해당 월/이전 월/주간 경계 월을 필요 시 추가 조회하고 중복 호출 방지. 기존 `pending` 수정 데이터는 서버 조회로 덮어쓰지 않음. `cloudEpoch`로 잠금 후 늦게 오는 응답 무시.
- `index.html`은 `mental.js?v=20261021-mental-sync1`로 캐시 갱신. 기존 체크리스트/수면 및 PIN 흐름 보존.

### 미완료 · 필수 수동 서버 설정
- **GitHub 소스/Google Sheet 수정으로는 실제 Apps Script 버전이 배포되지 않는다.** 사용자는 실제 Apps Script 편집기에서 최신 `apps-script/Code.gs` 붙여넣고 기존 웹앱 '새 버전' 배포, Script Properties `YUHA_MENTAL_ACCESS_KEY` 12자 이상 별도 비밀 설정 필요. 연결 키는 GitHub/프런트 코드/문서에 기록하지 않는다.
- 앱 → 아내 회복 → 기록 저장과 개인정보 → 접근 암호 입력/연결 → 상태가 '비공개 동기화 연결됨'으로 표시될 때까지 실제 완료 아님. 다른 기기도 첫 연결 필요.
- QA: JavaScript parse 및 구현 전제 정적 검사, Sheets 메타데이터/헤더 검증. 실제 Apps Script 메서드 호출, 편집 동기화, 교차기기 재조회, 연결 실패 복구는 **라이브 서버 배포 후 검증 필요**. 사용자 기록은 테스트 목적으로 변경하지 않음.
- 개인정보: Google Sheet 공유 권한이 바뀌면 해당 Sheet의 `MENTAL_LOG`를 직접 열람 가능해짐. 클라이언트 PIN은 Sheet 접근을 통제하지 않는다.

## 21. 2026-10-21 — Apps Script 갱신 후 프론트 배포

- 사용자 확인: 연결된 Apps Script의 `Code.gs` 갱신은 사용자가 직접 완료. 새 버전의 실제 웹앱 배포 및 `YUHA_MENTAL_ACCESS_KEY` Script Properties 설정 여부는 프론트 코드만으로 증명하지 못하므로 구분한다.
- `mental.js`: PIN 해제 후 서버 인증 미연결 상태에서 상단에 '기록 동기화 연결' 버튼을 노출. 버튼을 누르면 기존 '기록 저장과 개인정보'를 펼치고 해당 위치로 스크롤하여 암호 입력/연결 UI 접근을 단축. 현재 미연결 상태를 '서버 동기화 미연결 · 기기에만 저장 중'으로 명확히 표시.
- `mental.js`: Apps Script에 설정하는 별도 12자 이상 접근 암호와 화면 잠금 PIN의 차이를 명시. 인증되지 않은 상태에서 자동으로 서버에 기록을 전송하거나 개인 기록을 외부에 노출하지 않음.
- `index.html`: `mental.js?v=20261021-mental-sync2`, `bridge-client.js?v=20261021-mental-sync2`, `mental.css?v=20261021-mental-sync2`로 자산 캐시 무효화. 프론트는 기존 `config.js`의 `/exec` URL과 브리지 `getMentalMonth`, `syncMentalEntry` 호출 유지.
- 검증: 원본 체크리스트·수면 DB 및 실 회복 기록을 테스트 목적으로 변경하지 않는다. GitHub Pages 작업 성공은 Apps Script 배포/암호 설정/실 데이터 양방향 동기화 성공과 구분한다.
- 사용자 실행 경로: PIN 해제 → 상단 '기록 동기화 연결' → Apps Script Script Properties에 설정한 비공개 접근 암호 입력 → 연결 → 상태 '비공개 동기화 연결됨' 확인. 기존 4자리 PIN을 서버 암호로 사용하지 않는다.

## 22. 2026-10-21 — 별도 연결 버튼 제거 및 기기 자동 동기화

### 원인과 설계
- 사용자 요청: 아내 회복 탭은 수면/체크리스트처럼 입력하면 알아서 원격 자동 저장되어야 하며 매번 '기록 동기화 연결' 버튼을 눌러선 안 됨.
- 기존 코드에서 `getMentalMonth`, `syncMentalEntry`는 Apps Script `YUHA_MENTAL_ACCESS_KEY` 검증을 요구한다. 이 암호를 공개 GitHub 프론트 소스에 넣거나 인증을 없애면 개인 정서 기록이 공개 API에서 조회될 수 있으므로 금지. 대신 인증 성공한 기기에 한해 자동 재연결을 구현한다.
- `mental.js`: 중복 상단 동기화 연결 버튼 제거, 최초 미인증 시 '기록 저장과 개인정보' 패널을 위쪽에 펼쳐 인증 입력. 성공 시 자동 서버 읽기/저장과 기존 pending 큐 동기화 사용.
- 옵션: 사용자가 체크박스 '이 기기에서 자동 동기화 유지'를 명시적으로 선택한 경우에만 별도 강한 접근 암호를 `localStorage`(`yuha_mental_sync_device_v1`)에 저장. 다음 브라우저 실행 후 PIN 해제 시 `readSyncSession()`이 `sessionStorage`→`localStorage` 순서로 찾고 `activate()`를 자동 호출한다. 비선택은 종전처럼 탭 세션에서만 자동 인증.
- 비공개 연결 끊기는 세션/기기 인증키를 모두 지우고, 기존 날짜별 실제 로컬 기록과 미동기화 큐는 보존한다. 인증이 틀린 경우도 저장한 접근 키 제거; 일시적인 네트워크 오류는 로컬 편집을 유지.
- `index.html` 캐시 버전은 `mental.js?v=20261021-mental-autosync1`, `mental.css?v=20261021-mental-autosync1`. 새 Apps Script 함수 변경 없음. GitHub Pages 배포는 `main` 자동.

### 검증·잔여 위험
- 소스 문법 검사와 조건별 렌더/상태 경로를 확인하고 실제 서버 데이터는 테스트용으로 수정하지 않는다. 실제 사용기기 PIN 해제·동기화 결과 확인은 별도다.
- 기기 저장 접근키는 브라우저에서 암호화되지 않는다. 이 기능은 개인 소유 신뢰 기기에서만 명시적 선택; 민감 내용이 있는 비공개 서버의 보안 수준과 사용 편의성 간 타협임을 UX/README에 고지한다.

## 23. 2026-10-21 — PIN 재로그인 유지 / 서버 자동 저장 / 별도 연결 제거

### 사용자 의도 및 확정 기능
- 매번 아내 회복 탭에 진입할 때만 PIN 숫자패드로 4자리 로그인, 로그인 성공 후 수정은 **다른 탭과 동일하게 자동으로 원격 저장**, 탭 이탈 시 다시 잠금. 별도의 동기화 연결 UI, 암호 입력, 저장 버튼, 브라우저 PIN 기억 옵션 불필요.
- 현재 `main` 프론트 `mental.js`: PIN 성공 후 `activate(enteredPin)` 호출 → `getMentalMonth(PIN,year,month)` 자동 조회 → 미전송 `pending` 서버 자동 전송. 기존 `changes()`→기기 저장→`scheduleCloud()` 유지. 4자리 PIN은 탭 활성 동안에만 메모리에 보관하며 잠금 시 초기화. 이전 방식에서 브라우저에 저장했던 강한 서버 암호는 첫 PIN 해제 시 삭제. 기존 실제 데이터 초기화 없음.
- `cloudPanel`은 연결 UI를 제거하고 자동 동기화/오프라인 보관 안내만 출력. 상단 연결 버튼은 앞선 배포에서 이미 제거. `index.html`의 프론트 캐시 키는 `mental.js?v=20261021-pin-login-sync1`.

### 백엔드 변경 / 반드시 다시 배포
- 기존 Apps Script 백엔드는 `YUHA_MENTAL_ACCESS_KEY` 12자 이상 암호 인증을 요청했으므로 **프론트만 바꿔서는 PIN-only 서버 동기화가 실패**한다. GitHub `apps-script/Code.gs`의 `mentalValidateAccess_`가 PIN-only 경로를 추가했고, `mentalValidatePin_`에서 SHA-256 확인+서버 측 시도 제한(실패 5회 → 15분 전역 제한)을 수행. 과거 비공개 접근 암호를 쓰던 구형 클라이언트 호환은 유지.
- 앱 소유자가 이미 이전 버전을 배포했더라도 이번 서버 변경 커밋이 포함된 최신 `Code.gs`를 실제 Apps Script에서 **다시 교체 후 기존 배포 새 버전으로 갱신**해야 한다. GitHub Actions는 Pages만 배포하고 Apps Script는 갱신하지 않는다.
- 테스트 범위: JavaScript 문법 확인 및 가상 인증/잠금 시나리오 검사. 실제 Google Sheets에 테스트 입력·초기화·강제 저장하지 않음. 휴대폰 실사용 동기화 검증은 Apps Script 새 버전 배포 후 별도.
- 위험: 4자리 PIN은 서버 인증에 약하며 공개 소스의 PIN 다이제스트가 제3자에게 분석될 수 있다. 전역 실패 제한은 보안 완전 대체가 아니며 악용 시 서비스 거부 가능. 개인정보 보호 강화가 우선이라면 서버 암호 기반 인증이나 Google 사용자 인증 설계를 재도입해야 한다.

## 24. 2026-10-21 — 카카오톡 내장 브라우저는 성공, Chrome은 연결 오류

### 사용자 제공 증거
- 아내 폰: 카카오톡 안에서 열면 체크리스트/서버 연결이 됨. 동일 URL을 **다른 앱으로 열기 → Chrome**에서 열면 헤더 '연결 오류', 최초 데이터 캐시 없이 체크리스트 로딩 고정, 상단 가상 진행률 92%.
- 92%는 실서버 진행률이 아니라 `estimatedRequestPercent()`에 의한 최대 추정치. 원본 Sheets 장애로 단정하면 안 됨. 브라우저 프로필별 Google 인증/iframe 정책 가능성이 높고, Google의 다중 계정 Apps Script 접근 제한 관련 공개 이슈도 있으나 실제 기기 원인 확인 전 확정 금지.

### 적용된 프론트 복구 (Apps Script 코드 변경 없음)
- `bridge-client.js`: Apps Script iframe 생성 후 11초 내 nonce 검증 `ready` 메시지가 없으면 오류 상태와 지수형 재접속. 기존 18초 경고만 출력하고 기다리던 방식 개선. 초기 큐가 영구 보류되지 않도록 2회 타임아웃 후 queued 작업 failure callback을 반환. 3번째 시도 이후 서버 연결되면 해당 기기가 스스로 새 요청 가능.
- RPC가 65초 걸려 타임아웃이면 실패 알리고 재연결. 프레임 재생성 시 기존 진행 중 요청 실패 콜백 호출. 백그라운드에서 복귀/네트워크 복귀 시 미연결 상태 재접속. `m.ok=false`는 서버 업무 로직 오류로 취급해 전체 브리지를 고장으로 오분류하지 않음.
- `index.html`: 캐시 없는 새 기기에서 최초 `getAppData` 실패 시 오류 UI(수동 '다시 연결', 서버 URL 직접 열기 및 계정/서드파티 쿠키 확인 설명)를 표시. 정상 브리지 재연결 이벤트를 받으면 최초 목록 재조회 스케줄. 모든 사용자 기록과 미동기화 캐시는 변경·초기화하지 않음.
- `index.html`의 `bridge-client.js?v=20261021-bridge-recovery1`로 모바일 캐시 갱신. 기존 `config.js` /exec URL은 그대로.

### 정적·모의 검증 및 잔여 한계
- 브리지 JS 및 `index.html` inline script 문법 검사 PASS.
- V8 가상 브라우저에서 최초 iframe 생성, 초기 요청 대기, 11초 타임아웃, 2번째 프레임 교체, 두 번째 무응답에서 대기 요청 실패 콜백, 3번째 ready 복구, 정상 RPC 응답 및 중복 실패 없음 **8항목 PASS**.
- **Google이 해당 Chrome 계정/쿠키를 차단하는 경우 JavaScript 재시도만으로 해결되지 않음.** 사용자 기기 Chrome에서 오류 화면의 'Google 서버 주소 직접 열어보기'를 통해 로그인/접근 거부 여부 확인 후, 기존 Apps Script 웹앱 배포 접근 범위 또는 Chrome 계정·사이트 설정을 확인해야 함. 무조건 공개 배포로 권장하거나 인증·데이터 접근 제한을 제거하지 말 것.

## 25. 2026-10-21 — 아내 회복에 남편의 오늘의 편지 추가

### 요청·사용 흐름
- 남편이 아내 회복에 날짜별 짧은 편지/한마디를 작성하고, 아내는 본인 기기에서 같은 날짜를 열어 읽는 형태. 기존 아내 회복 PIN 입력(매 진입 4자리), 별도 서버 로그인 없음.
- UI: `mental.js`에서 `husbandLetterHTML()`를 요약 지표 앞에 배치. '편지 쓰기/수정/편지 접기', 따뜻한 종이 카드, 읽기 모드 줄바꿈·서명, 편집 모드 1,000자 제한과 입력 즉시 로컬 자동 저장. `mental.css`에 `.mental-letter-*` 스킨 및 355px 이하 대응. 현재 선택 날짜 기준 카드 갱신; 달력·주간·월간 선택과 연동. 7개 지표 통계에는 포함하지 않음.
- 로컬 모델: 기존 `yuha_mental_recovery_local_v1`에 `husbandLetter` 속성 추가(빈 문자열 기본). `yuha_mental_recovery_pending_v1`에 `letterOnly` metadata 추가. 이전 자료는 `normalize()`에서 자동 호환. 글자마다 `changes(date,fn,true)` 로컬 기록, 서버는 원래 debounce `scheduleCloud()`.
- 서버: 동일 `MENTAL_LOG` A:C, 같은 JSON row의 `husbandLetter` 저장. `syncMentalEntry({letterOnly:true})` 요청 시 락 안에서 서버에 있는 최신 회복 기록을 읽고 **husbandLetter 필드만 merge**, 최신 점수와 아내 메모는 그대로 보존. 일반 요청은 기존 expectedRevision 충돌 감지 유지. 성공 응답 `serverEntry`로 프론트가 최신 점수를 재수신.
- 새 백엔드 지원 판별: `getMentalMonth`의 `schemaVersion:2`. 기존 `schemaVersion:1`은 신설 필드를 서버에서 잘라버려 유실 위험이 있으므로 프론트는 신설 편지의 업로드를 막고 로컬/pending으로 보존하며 '최신 Apps Script 배포 필요'를 명시. 프론트 버전 `mental.js?v=20261021-husband-letter1`, `mental.css?v=20261021-husband-letter1`.
- 서버 배포 별도 수행: GitHub Actions는 Pages만 자동. 사용자에게 <https://github.com/hossea123456789-design/YUHA-CARE/blob/main/apps-script/Code.gs> 최신 코드로 **실제 Apps Script 교체 후 기존 웹앱 새 버전 재배포**가 필수. 기존 `/exec` 주소 및 Google Sheets 데이터 유지.
- 회귀: 동일 날짜 다른 기기 아내 점수 수정 + 남편 편지 생성/수정/삭제(빈 내용)에서 기존 회복 기록 보존, 오래된 서버 스키마에서 전송 보류, 재진입 시 PIN/서버 조회 후 새 편지 표시, XSS 엔티티 및 1,000자 제한 점검. 실 서비스/사용자 기록은 테스트로 수정하지 않음.

## 26. 2026-10-21 — 편지 봉투 밀봉 후 열람 상태 동기화

### 신규 UX
- '아내 회복' 위쪽 편지 카드에서 '편지 쓰기' 또는 '수정' 후 입력은 **draft 상태**로 UI 메모리 `letterDraft`에만 반영. 입력 완료 전에는 `changes()` 호출하지 않고 자동 원격 저장하지 않음. '취소' 시 초안을 버리고 기존 봉투/열림 상태 복원.
- 하단 **'✉ 입력 완료 · 편지 봉투 닫기'**: 비어 있으면 오류, 작성 완료 시 `changes(date, ..., true, "seal")`로 본문 + `husbandLetterStatus:"sealed"` + `husbandLetterOpenedAt:""`을 로컬/pending 저장하고 봉투/미열람 UI 표시. 봉투 아래 '편지 열기' 클릭으로 `changes(...,true,"open")` 호출, `husbandLetterStatus:"opened"`, `husbandLetterOpenedAt` ISO timestamp 기록. 읽음 후 본문 렌더링.
- 같은 4자리 PIN을 남편·아내가 공유하므로 누가 편지 열기를 클릭했는지 신원 확인 불가. 현재 UX에서 열린 상태는 버튼 클릭으로 기록하며 아내만 클릭했다는 인증을 주장하지 않는다.

### 스키마·저장·동기화
- `mental.js`: `empty()/normalize()`에 `husbandLetterStatus` / `husbandLetterOpenedAt`. 구형 본문은 `opened` 처리. pending 메타데이터 `letterAction:"seal"|"open"` 저장/복원하며, 로컬 편집 중에는 서버 전송 없음. `changes()` 기존 debounce 재사용.
- `apps-script/Code.gs`: `mentalValidateEntry_`가 신규 상태 필드를 유지. `getMentalMonth`의 `schemaVersion:3`; 서버 `syncMentalEntry`가 `letterAction`에 따라 (1) 밀봉 시 기존 서버 row의 다른 필드는 보존하고 편지 필드만 바꿈 (2) 열람 시 서버 본문이 요청 본문과 같은지 확인하고 상태+열람시각만 갱신 (3) 이미 열람 상태면 timestamp 멱등 유지. 타 기기에서 본문을 바꾼 경우 conflict로 대응. 일반 수정의 expectedRevision 검증 유지.
- 프론트 `letterBackendSupported`는 서버 응답 버전 `>=3`에서만 참. 미지원일 경우 pending 편지 작업을 업로드하거나 완료로 인정하지 않고 로컬에 보존. **실제 Apps Script 프로젝트는 GitHub 자동 배포 대상이 아니므로 사용자가 `apps-script/Code.gs` 최신 파일을 다시 붙여넣고 웹앱 새 버전 배포해야 함.** 기존 `/exec` 주소 유지.
- UI CSS `.mental-letter-envelope`/ `.mental-letter-open`/`.mental-letter-submit` 등 44px 이상 터치 버튼. `index.html` JS/CSS 캐시 `?v=20261021-letter-envelope2`.
- 실 사용자 기록과 Google Sheets 값을 테스트 중 수정하지 않음. 검증은 클라이언트/Apps Script 구문 검사, HTML 생성 및 서버 메모리 모의 점수 동시수정 테스트. 실기기 Chrome/Kakao/Apps Script v3 전환 성공 여부는 배포 후 확인 필요.
- 빠른 열기 예외: 입력 완료 직후 서버로 sealed 단계가 업로드되기 전에 open 요청이 생기면, 서버 `letterAction:"open"`은 동일 본문이 이미 저장된 경우 읽음만 반영하고, 서버 revision이 요청의 expectedRevision과 같으면 본문과 읽음을 한 번에 원자 저장. 서버 revision이 달라진 타 기기 변경은 conflict 반환. 시뮬레이션 검증 완료.

## 27. 2026-10-22 — 편지 SVG 고급화 및 봉투 열기 애니메이션

### 적용 범위
- 사용자 요구: 아내 회복 편지의 기존 저품질 💌 이모지 삭제. 인장으로 봉인된 고급 편지지/봉투 비주얼, 개봉 시 과하지 않은 미세 연출을 앱에 **실제 반영**.
- 신규 텍스트 SVG 자산: `assets/mental-letter-sealed.svg`(정교한 아이보리 종이 재질, 버건디 식물 문양 왁스 인장), `assets/mental-letter-opened.svg`(인장 분리 및 편지지 공개). 장치 픽셀밀도와 무관하게 선명, 외부 서버 이미지 의존 없음. 동일 360×250 viewBox, SVG 종이 패턴·그라디언트·소프트 그림자.
- `mental.js`: `husbandLetterHTML()`의 sealed 카드에 두 이미지 겹치기, 기존 버튼은 그대로. click 처리에서 이중 클릭 금지 → `is-opening` → 약 620ms 후 로컬 `opened`/열람 시각 업데이트 + 기존 `changes(...,true,"open")` 원격 동기화 + 편지 본문 렌더링. 해당 날짜/본문이 그 사이 변경되거나 다른 탭 잠긴 경우 대기 중 클릭 무시.
- `mental.css`: 단순 입체감 부여, 밀랍 인장 열기 `mentalWaxSeparation`(0.37초), 열린 봉투 `mentalEnvelopeReveal`(0.6초), 종이 본문 `mentalLetterPaperIn`(0.3초). 과한 스파클/파티클 금지. `prefers-reduced-motion` 동작 및 모바일 카드 너비 유지.
- `index.html`: JS/CSS 캐시 `20261022-premium-wax1`. Google Apps Script API, `MENTAL_LOG`, PIN 흐름 및 편지 데이터 스키마 변화 없음. 이전 기능에서 실제 Apps Script v3 배포가 완료되어 있다면 이 변경 자체 때문에 재배포할 필요 없음.

### 검증
- `mental.js` 문법 검사, SVG 경로/파일 실제 존재 확인, sealed/opened 이미지 URL, 읽음 액션 유지, 모션 감소 옵션과 중복 클릭 차단 검증. 실제 기기에서 애니메이션 체감, Chrome·카카오톡 WebView의 로딩은 배포 후 직접 확인 필요.

## 28. 2026-10-22 — GitHub Pages SVG 누락 배포 오류 수정 및 실 URL 검증

### 사용자 실사용 스크린샷으로 확인된 문제
- 아내 회복 탭에서 밀랍 봉투 이미지 영역이 깨진 이미지 아이콘/빈 박스로 표시되고 봉투 연출이 보이지 않음.
- 직접 원인: `.github/workflows/pages.yml`의 기존 `Collect only public web files`가 `index.html/design.css/mental.css/mental.js/bridge-client.js/config.js` 파일만 `public-site`에 복사하고 **`assets/mental-letter-{sealed,opened}.svg`를 빠뜨림**. 저장소 존재/문법 검사는 실제 공개 URL 정상 로딩의 증거가 아니며 이전 검증·완료 안내는 불충분했음.

### 이번 수정
- Pages 배포 workflow에 `mkdir -p public-site/assets` 및 두 SVG를 해당 경로에 복사하는 단계 추가.
- 배포 전 자동 검증: `node --check public-site/mental.js`; `xml.etree.ElementTree`로 두 SVG 파싱; 두 SVG의 크기·파일 존재·JS 참조 및 index JS/CSS 캐시 버전 확인. 누락 시 배포 실패.
- 배포 후 자동 검증: `steps.deployment.outputs.page_url` 기준으로 **두 개 공개 SVG URL에 curl HTTP GET**. HTTP 4xx/5xx 실패 처리 및 10회 재시도, 응답 본문의 `<svg` 존재 확인. 파일 부재 시 실행 실패.
- 최종 workflow 커밋 `c4550f176567c6693eab7c58be416528edaff175`의 GitHub Actions run `39688882317`에서 `Collect public web files and letter artwork`, `Verify artwork paths and integrity before publishing`, `Run actions/deploy-pages@v4`, `Smoke test published envelope artwork` 모두 **success** 확인. GitHub Actions 체크 결과는 파일이 사이트에서 HTTP로 제공됨을 확인하는 것이며, 사용자 삼성 실기기의 CSS 애니메이션 동작을 대신하지는 않음.
- 서버 Apps Script API 변경 없음, 기존 편지/읽음/아내 회복 점수 및 pending 기록 데이터 변경 없음. 단순 프론트 이미지 파일 배포 복구.

## 29. 2026-10-26 — 아내 회복 메모 전체 글자 표시 및 텍스트 줄바꿈

### 원인/현상
- 실제 모바일 스크린샷에서 '오늘의 메모' 긴 텍스트 중 일부만 보임. 기존 `mental.js`의 `<textarea rows="2">`와 `mental.css`의 `min-height:68px` 때문에 긴 메모가 내부 스크롤 상태로 보였고, 작은 글꼴(12px) 및 정보 라벨/태그의 줄바꿈 제약이 가독성을 낮춤.
- 저장/동기화 오류가 아니라 텍스트 입력창의 가시 높이/반응형 스타일 문제. 실제 사용자 텍스트와 서버 데이터를 수정하거나 삭제하지 않음.

### 실제 변경
- `mental.js`: `fitMemo()`가 `scrollHeight`에 맞춰 메모 textarea 높이를 최소 96px부터 재설정. 렌더 직후, 입력마다, '오늘의 상황' 세부정보를 펼친 직후 프레임에 맞춰 재실행. `rows=3` 및 접근성 라벨 추가. 기존 350ms debounce `changes()` 로컬 자동 저장과 서버 자동 동기화 유지.
- `mental.css`: 메모 글꼴 14px/line-height 1.65, 줄바꿈 `overflow-wrap:anywhere`, 스크롤 대신 내용에 맞춰 전체 높이 자동 확장. 선택 태그 11.5px 및 자동 줄바꿈, 저장 상태 영역 flex wrap, 개인시간 라벨·세부 제목 줄바꿈 허용.
- `index.html`: 프론트 캐시 `mental.js?v=20261026-memo-fit1` 및 `mental.css?v=20261026-memo-fit1`.
- 연관 없는 PIN/서버 API/편지 열람/수면·체크리스트 및 실제 Google Sheets 기록 변경 없음. Apps Script 재배포 불필요.

### 검증
- JavaScript 및 `index.html` inline 스크립트 문법, 진입·입력·세부정보 열기 시 메모 높이 확장 경로, 162/302px 및 최소 96px 모의 계산, 줄바꿈 CSS, 편지 기존 액션 등 15개 정적/단위 체크 통과.
- GitHub Pages 배포 워크플로에 JS 구문, SVG 자산 및 실제 공개 URL 확인 기능 있음. 실제 특정 삼성 기기 표시 상태는 사용자 실기기 검증 별개.

## 30. 2026-10-26 — 메모 입력 데이터 유실 방지 / 서버 원문 확인

### 원인 재조사
- 사용자 피드백: 높이 자동 확장 패치 후에도 '오늘의 메모' 일부 텍스트가 보이지 않으며 선택해도 뒷부분을 찾을 수 없음.
- Google Sheets `MENTAL_LOG` **읽기 전용** 조회: 2026-10-21 메모 65자, 2026-10-25 메모 88자. 둘 다 기존 600자 제한에 못 미치므로 단순 maxlength로 잘린 사례라고 판단할 근거는 없음. 기록된 원문 자체가 불완전할 가능성은 있으며, 서버에 없는 부분을 프론트가 복원할 수는 없음. 사용자의 실제 사적인 내용은 로그/문서/테스트로 전재하지 않는다.
- 잠재적인 데이터 유실 경로 확인: 이전 코드가 input 이벤트 뒤 **350ms 후** `changes()`를 호출하는데, 서버 연결/월간 조회 완료 콜백이 `render()`에서 **전체 `screen.innerHTML`을 교체**함. 사용자가 입력 중일 때 이 콜백이 도착하면 350ms 지연 입력이 저장 전에 사라지거나 포커스를 잃을 수 있음.

### 실제 수정
- `mental.js`: 메모의 `input`/IME `compositionend`/blur에서 곧바로 `changes(date,...)` 호출하여 **localStorage와 미전송 큐를 동기식으로 기록**. 서버 전송은 기존 `scheduleCloud(1800)` debounce로 유지. 입력 필드에 `data-mental-memo-date`를 넣어 날짜가 바뀌더라도 오기록 방지.
- `render()`: 렌더 직전에 활성 메모/선택 커서/원본 확인 창 열림 상태를 보관, 입력과 `records`가 다르면 먼저 저장한 후 새 DOM을 그리고 같은 날짜라면 포커스·선택 위치 복원. 서버 응답 중 갑자기 편집하던 글이 사라지는 현상을 방지.
- 편집 textarea는 `scrollHeight`에 따라 최소 115px까지 확장. 모바일 높이 자동 조절이 실패해도 텍스트가 숨겨지지 않도록 CSS 스크롤/수동 리사이즈 복원(`overflow-y:auto;resize:vertical`).
- `오늘의 메모` 아래에 선택 가능한 **'저장된 메모 원문 전체 보기'** 접이식 읽기 전용 UI와 현재 입력량 `N/600자` 표시. 사용자가 화면 잘림인지 실제 기록 잘림인지 눈으로 판단 가능. 서버와 Google Sheets 열 값은 변경하지 않음.
- `index.html` 캐시 키 `20261026-memo-integrity2`; Apps Script 재배포 필요 없음. PIN/편지/점수·체크리스트/수면 로직 변경 없음.

### 유의사항
- 이전에 서버에 일부만 저장된 메모는 실제 입력을 복원할 원본이 없다면 재구성이 불가. 개인 기기 localStorage에 이전 초안이 남아 있을 수 있으나 앱이 자동 덮어쓰는 위험이 있으므로 데이터 삭제/캐시 초기화 지시 금지.

## 31. 2026-10-26 — 외부 출처 1,000개 공감 문구 일일 표시

### 사용자 확정 요구 및 선정 원칙
- 단순 동의어 치환으로 1,000개를 생성하지 않고 **찾아온 실제 공개 자료의 문장**을 앱에 저장. 위로·공감·감정 인정·육아와 병행하는 일상의 부담·자기돌봄·가족 역할·회복을 중심으로 추출.
- 원자료: `hjkim811/KMI` `kmi.json` (Kim et al. 2025, NAACL, CC BY 4.0). 연구 데이터는 전문가 감수를 거친 **LLM 기반 가상 상담 대화**이며 실제 상담기록·실제 개인에게 한 말이 아님. 후보 therapist 발화(주로 Affirm/General/Complex Reflection/Give Information)를 긍정적 키워드/상황-특수 항목 제외/길이 제한/중복 제거 후 1,000개 선택. 자동 규칙 기반 선별로서 전수 수동 문장 검수는 하지 못했음. 특정 사람의 실제 상태를 단정하거나 치료를 보장하는 표현으로 오인하지 않도록 UI 안내 추가.
- 라이브러리 `recovery-comfort-1000.js`: JS `window.YuhaCareComfortLibrary`, `quotes` 정확히 1,000개. 각 문장 `id,text,sourceDialogue,category,label`; KMI GitHub와 CC BY 4.0 URL, 변경/발췌 고지 포함.
- `mental.js`: `dailyComfortHTML()`를 아내 회복 소개 아래/남편 편지 위에 렌더. `Date.now()+9h` 서울 고정 날짜, 고정 시드 xorshift32 Fisher-Yates로 1,000개 순열 섞고 기준일(2026-10-26)부터 날짜 인덱스로 선택. 같은 날짜 같은 문장, 1,000일 무중복 순환, 점수 연동/데이터 추론 없음. 링크·문장 HTML 이스케이프.
- `mental.css`: 조용한 연녹색 인용 카드와 모바일 가독성, 출처/라이선스 링크. `index.html` `recovery-comfort-1000.js`를 `mental.js` **전에** 로딩, 스크립트/스타일 캐시 키 `20261026-comfort1000`.
- Pages 워크플로: 새 라이브러리 `public-site/`에 포함, node 구문 검사·문장/중복/출처/HTML 연결 검사, 배포 후 curl URL 검사. 이전 SVG 누락 배포 오류 재발 방지.
- **민감 정보 주의:** 공감 문구는 공개 데이터이며 사용자별 점수·메모·편지와 무관. 개별 회복 기록을 출처 연구자료 또는 GitHub 문구 파일에 넣지 않음. Apps Script 수정·Sheets migration 불필요.

## 32. 2026-10-27 — 상담체 위로 문구 대량 교체: 엄격 승인 59개

### 배경 및 검수 판단
- 사용자가 '감정을 소중히 여기고 이에 대한 확신을 갖게 되셨음이 마음을 가볍게 만드는 데 도움이 되었군요.' 등을 무의미/부자연스럽다고 지적. 기존 KMI 연구용 *가상 상담 발화* 1,000개 자동 키워드 추출본은 내담자 이전 답변을 전제하는 문구가 있어 '오늘의 위로'에 그대로 사용하기 부적합. 검수 없이 1,000개 전량 배포했던 단계는 되돌림.
- 목표 1,000개의 품질 확정은 미완료. **실제 승인 및 앱 제공 수는 59개**(KMI CC BY 4.0 원문 26개 + songys/Chatbot_data MIT 원문 33개). 품질 미통과 문구는 1,000개 채우기용으로 보존·노출하지 않는다.

### 기술 변경
- `recovery-comfort-reviewed.js`: `window.YuhaCareComfortLibrary`에 59개만 포함. 각 `quotes[].reviewed===true`, `sourceId`, KMI `sourceDialogue` 또는 songys CSV `sourceRow`; `sources`별 저자·URL·라이선스 포함. 외부 원문과 문자 그대로 대조해 59/59 일치 확인.
- `mental.js`의 `dailyComfortHTML()`은 `quotes.length===1000` 요구 삭제, 승인본 실제 개수로 표시. 개별 출처 저자/CC BY/MIT 링크 렌더, 기존 KST 날짜·고정 시드 셔플을 배열 길이에 맞춰 적용. 승인 문구 외 표시 금지. HTML 이스케이프 유지.
- `index.html`은 `recovery-comfort-reviewed.js?v=20261027-curated59`를 `mental.js?v=20261027-curated59`보다 먼저 로딩.
- 구형 `recovery-comfort-1000.js`는 메인 저장소에서 삭제; Pages public-site 복사 제외. `assets/recovery-comfort-license.txt`를 함께 배포하여 원본 Songys MIT 사용 허가 전문과 KMI CC BY 링크 공지.
- `.github/workflows/pages.yml`: 최소 40개 검수 통과, 승인 표식/출처 필드/고유 문자열/문장 길이/라이선스/유명 부적절 원문 재등장 검사, 공개 정적 URL 상태 HTTP GET 검증. 검수 없는 1,000개 자동 복귀 방지.
- Google Sheets/회복 상태 값/서버 PIN/편지/체크리스트/수면 저장 로직은 전혀 변경하지 않음. Apps Script 재배포 불필요.

### 재검수 및 잔여 이슈
- 신설 정적 파일의 JS 문법·앱 JS/인라인 스크립트 문법, 실제 원자료(KMI kmi.json 및 songys ChatbotData.csv)와 59개 문자열 대조, 유일성 59개, 라이선스·출처, KST 날짜별 59일 무중복 회전, 지적받은 잘못된 문구 미포함 **모두 통과**. 실제 삼성 디바이스의 화면 표시는 사용자 실기기 확인 별개.
- 원래 요청한 약 1,000개 완전 승인본은 준비되지 않았으므로 향후 추가 검수 시 기록에 정확한 숫자를 표시하고, 대량 업로드 전 각 문장 독립성/정서적 적합성/출처 확인 필수.

## 33. 2026-10-27 — 라이선스 확인된 외부 위로 문구 1,000개로 확장

### 요청과 결과
- 요구: 숫자만 채우는 반복 생성문이 아니라 **실제 공개 자료에서 찾은 위로·공감 문장 1,000개**를 아내 회복 탭에 날짜별로 표출. 기존 앱은 59개 엄격 선별본을 사용 중이었음.
- 현재 파일: `recovery-comfort-reviewed.js`에 **1,000개 원문**. 이전 59개 모두 유지 + 추가 941개(주제/맥락/중복 자동 검사).
- 출처: `hjkim811/KMI` CC BY 4.0 (857개, `sourceDialogue` 원본 번호), `songys/Chatbot_data` MIT (143개, `sourceRow` CSV 줄 번호). 1,000개 전수 원자료 **문자 단위 대조 일치**, 중복 0, 각 행 출처/라이선스 추적 가능. KMI는 전문가의 개별 상담 원문이 아니라 외부 연구용 **합성 가상 대화**임을 앱/문서에서 구분.
- **고지 필수**: 59개 `reviewed:true` (개별 에디토리얼 검토), 신규 941개 `screened:true` (자동·규칙 기반 정제). 941개를 사람이 일일이 검토한 것처럼 안내해서는 안 되며, 전문적 위로 효능 검증으로 간주하지 않는다. 실제 표시 문구는 상담 중간 맥락이 남을 수 있어 향후 사용자 피드백 기반 교체 대상.
- UI `mental.js`: `quote.screened===true`인 문구를 날짜별 시드 셔플로 1개 표시하고, '출처 확인된 1000개 문장' 및 검수 수준 안내. 기존 59일 순환 → **1,000일 순환**. 출처 저자/라이선스 링크 유지.
- `index.html`: `recovery-comfort-reviewed.js?v=20261027-sourced1000-v2`, `mental.js?v=20261027-sourced1000-v2` 캐시.
- `.github/workflows/pages.yml`: 40개 이상 검사→**정확히 1000개** 검사로 변경, 59개 기존 개별 선별본 존재, 모든 문구 `screened:true`, 출처 식별, 고유성, 기존 금칙 문자열, JS 파싱, SVG 및 공개 URL HTTP 테스트.
- 회복 서버 Code.gs, 개별 점수·편지·기타 사용자 데이터 수정 없음; Apps Script 재배포 불필요. Pages main 자동 배포만 확인.


## 34. 2026-10-28 — 아내 회복 기록 실사용 유실 조사 및 긴급 보존 패치

### 실제 DB 확인 (읽기 전용)
- 연결된 원본 Google Sheet \`MENTAL_LOG\` A:C 조회 결과: 2026-10-20~27 날짜 8행 중 **7개 점수를 모두 보유한 날은 10/20, 10/21, 10/24, 10/25 (4일)**.
- 10/22, 10/23, 10/26, 10/27은 서버 JSON의 7개 점수가 모두 null이며, 날짜별 남편 편지만 포함. 이는 **해당 날짜의 아내 입력이 서버 DB에 저장돼 있지 않음**을 뜻하며, 사용자가 실제 입력하지 않았다는 뜻은 아님.
- 사생활 보호: 점수 수치, 메모 본문, 편지 본문은 공개 GitHub에 전재하지 않음.
- 원본 시트 **절대 수정/초기화하지 않음**. 복구 조사용 Google Sheet 사본 생성: \`유하 육아 도구 모음 - 데이터 유실 조사 백업 2026-10-28\` (Google Drive에 보관).
- 이전 Drive revision 일부(10/21~10/25)를 열람했고 점수가 없는 일부 날은 그 시점에도 0개였음. 버전 전체 전수조사는 API rate limit으로 미완료. 데이터가 과거 존재했다가 삭제됐는지 아직 확정할 수 없음.
- 아내 본인 휴대폰에서도 4건만 표시된다는 실사용자 보고. 남편 휴대폰 저장 기록 유무와는 관계 없음.

### 확인된 유실 가능 코드 경로
- 과거 \`activate()\`와 \`fetchMentalMonthIfNeeded()\`는 \`pending[date]\`가 없으면 \`records[date]=normalize(date,serverRow)\`를 **조건 없이** 수행. 서버가 빈 점수 데이터일 때 기기의 보다 풍부한 로컬 데이터가 덮어써질 수 있었음.
- 상태 라벨의 일반 \`기록 저장됨\` 표시는 서버 저장 성공을 뜻하지 않아 실사용자가 오인할 여지가 있었음.
- 특정 날짜의 실제 데이터 유실 원인은 로그/기기 데이터 부재로 **확정되지 않음**. 별도로 서버 연결 오류, 동기화 지연, 앱 접속 출처별 localStorage 분리도 검토 필요.

### 완화 패치
- \`mental.js\`: 두 서버 조회 경로를 \`mergeCloudMonth\`로 통일. 기기에 점수가 더 많거나, 점수/메모/태그/편지 상세가 서버와 달라 기기에서 보존할 가치가 있으면 서버 레코드로 덮어쓰지 않고 \`locallyProtectedDates\`에 기록.
- 자동으로 서버 기록을 강제 덮어쓰거나 복구를 가장하지 않음. 사용자가 입력한 원본을 우선 보호하며 충돌 원인 조사 전 자동 승격은 금지.
- \`archiveMental\`: 매일 쓰기 직전 및 서버 병합 직전 로컬 회복 저장소의 스냅샷을 브라우저에 별도 보관(최대 45개). **이 패치 이전에 이미 지워진 데이터까지 복원하는 기능이 아님**.
- \`기기 원본 백업\` 버튼: PIN 잠금 해제 후 브라우저의 \`STORE\`, \`PENDING\`, 스냅샷을 JSON 파일로 **수동 다운로드**. 이 파일은 사적인 정신건강 기록이므로 공개 저장소/채팅/메신저에 그대로 공유하지 말 것.
- UI 저장 라벨에서 기기 기록, 서버 전송 대기, 서버 조회, 기기 기록 보호를 분리. 사용자가 서버 저장 성공으로 잘못 해석하던 표현 제거.
- \`index.html\` 캐시 버전 \`mental.js?v=20261028-mental-preserve1\` 적용. Google Apps Script/실제 Sheets 행에 대한 쓰기 없음.
- GitHub 커밋 \`d394d079\` (보존 코드), \`1e0db84d\` (캐시 갱신). 실제 모바일 확인과 복구 가능성 조사는 별도.

### 다음 점검
1. 아내 휴대폰의 같은 앱 도메인과 기존 Apps Script 앱 도메인의 기기 저장 기록 및 스냅샷 존재 여부를 확인. 사이트 데이터 지우기 금지.
2. 서버에서 7개 점수가 없는 4일과 기기 저장 날짜를 비교. 서버가 빈 행을 갖는 상태에서 사용자 기록이 복원되면 **원본을 우선 백업**한 뒤 수동 대조.
3. 서버 버전 기록과 실기기 통신 실패를 추가 조사. 실제 점수 값은 사용자 동의 없는 테스트로 쓰지 않음.
4. 개선된 프론트 배포 성공과 입력→로컬 저장→서버 ACK→새로고침 재조회 플로우를 안전한 **테스트 데이터**로 검증.


## 35. 2026-10-28 — 기기별 감사 로그, 서버 저장 후 재조회 검증, 로컬 원본 복구

### 변경 원인
- 아내 휴대폰에만 남은 기록은 남편 휴대폰에서 조회할 수 없다. 서버가 비어 있어도 풍부한 로컬 기록을 자동 삭제하지 않도록 했던 기존 보호 패치만으로는 기기간 동기화가 완성되지 않는다.
- 남편 편지 저장 응답의 serverEntry를 휴대폰 records 전체에 할당하는 경로에서는 기존 아내 점수·메모가 소실될 가능성이 남아 있었다.
- 서버 ACK만으로 저장 완료를 안내했으며 독립 재조회 검증이 없었다. 기기별 접속·요청·충돌에 대한 감사 로그가 부족했다.

### 소스 변경 내역과 기기 식별
- 신규 mental-diagnostics.js: 기기별 랜덤 24자리 16진수 익명 ID(브라우저 저장소 단위), 기기 역할(아내/남편/공용·기타)을 사용자가 직접 선택. 자동으로 기기 소유자를 추측하지 않는다. Chrome과 카카오톡 인앱 브라우저는 저장소가 달라 다른 ID로 기록된다.
- 로컬 저장 키: yuha_mental_diagnostic_device_v1 / yuha_mental_diagnostic_role_v1 / yuha_mental_diagnostic_events_v1. 로그는 최대 500건을 보존하고 로그인된 세션에서 35건씩 서버로 전송.
- 수집 항목: 타임스탬프, ID, 선택 역할, OS, 브라우저, 인앱 여부, 화면 크기, 접속 origin, 요청 ID, 대상 날짜/월, 저장 대기 개수, 채워진 점수 항목 개수, 메모/편지 길이, 서버 기록 개수, 서버 revision, 전송/응답·충돌·재시도·스크립트/연결 오류 유형.
- 절대 기록하지 않는 항목: PIN, 서버 암호, 개별 점수 값, 메모/편지 본문, IP, 전체 User-Agent, 인증 쿠키. 진단 이벤트는 비밀번호나 회복 기록 원문을 담지 않는 허용 필드 목록만 저장한다.
- 아내 회복 화면의 기록 저장과 개인정보 패널에 기기 역할 설정·서버 최근 로그 조회(KST)·이 기기 진단 로그 JSON 내보내기 추가. 미지정 기기에는 상단 등록 안내 노출.

### 서버 진단 API
- apps-script/Code.gs의 새 MENTAL_AUDIT_LOG 시트(13열): 서버 read/save 성공·충돌·busy·변경 없음, 클라이언트의 로컬 편집/브리지/페이지 라이프사이클/재조회 결과를 메타데이터로 기록. 원래의 MENTAL_LOG와 기타 시트는 그대로.
- 기존 getMentalMonth의 선택적 기기 메타데이터 인자, syncMentalEntry의 선택적 diagnostics 필드를 사용해 읽기/쓰기 기록을 연계. 신규 reportMentalClientEvents, getMentalAuditLog 메서드를 PIN 인증과 함께 제공. 새 getMentalMonth 응답 schemaVersion 4.
- 감사 로그 기록은 LockService로 직렬화. 클라이언트 이벤트는 한 번에 최대 35건 쓰기 및 최근 ID 중복 회피. bridge-client.js와 Code.gs의 브리지 allowlist에 두 신규 메서드를 추가.
- 신규 Apps Script 배포 전에는 schemaVersion 3으로 동작하고 로컬 진단 이벤트만 쌓이며, 서버의 새 감사 로그는 아직 생성되지 않는다.

### 원본 보존 및 동기화 확인
- syncNext에서 저장 성공 응답만으로 pending을 제거하지 않는다. 같은 날짜를 별도 RPC로 재조회하여 revision과 저장한 필드가 일치할 때만 pending 삭제. 불일치·통신 오류 시 pending 유지 및 재시도.
- 편지-only 서버 응답에 아내 로컬 기록보다 적은 값이 포함되어 있으면 로컬 전체를 교체하지 않고 기존 점수·메모를 보존하며 편지/서버 revision만 병합. 이 차이를 진단 이벤트로 남긴다.
- 상단 배너에 서버 전송 대기/기기 원본 보호 건수를 표시. 다른 기기에 아직 보이지 않을 수 있음을 안내.
- 서버의 점수가 모두 비어 있고 로컬 기기에만 값이 있으며 미전송 변경이 없는 날짜에는 사용자 확인 후 안전한 수동 서버 반영을 제공. 원래 서버 revision 기반 충돌 검사, 로컬 사전 스냅샷, 서버 편지와 비어 있지 않은 메모 보존을 적용. 기존 서버 점수나 메모가 충돌하는 상황에는 자동 덮어쓰기를 허용하지 않는다.
- 과거 4일의 실제 기록 복구 여부는 아직 미확정이며, 기기 저장소 삭제/초기화는 금지한다.

### 배포 및 검증 기준
- 관련 프론트 소스, 브리지, Code.gs, Pages workflow를 main 브랜치에 반영. 테스트 파일 tests/mental-diagnostics.test.js는 실제 사용자 기록이 없는 합성 데이터 전용.
- CI에서 프론트 JS 및 Code.gs 구문, 배포 참조, 로컬 저장 보호, 편지 ACK, readback 불일치 시 pending 유지 등의 테스트 실행. 성공한 CI SHA와 배포 결과는 별도로 확인하고 기록.
- **필수 미완료 운영 작업:** 기존 Google Sheet에 연결된 Apps Script의 실제 Code.gs를 GitHub 최신 버전으로 교체하고 배포 관리에서 기존 웹앱을 새 버전으로 배포. 기존 /exec URL과 원본 시트는 절대 교체/삭제하지 않는다.
- 서버 응답 schemaVersion 4 확인, 서버 MENTAL_AUDIT_LOG 실제 생성, 아내·남편 휴대폰의 역할 설정과 동일 날짜 저장/재조회 교차 검증은 별개. GitHub Pages 성공만으로 서버 로그 활성화나 실제 두 기기 데이터 일치를 주장하지 않는다.
- 보안 주의: 공개 JS의 4자리 PIN 해시는 비밀번호 수준의 서버 보안을 제공하지 않는다. 서버 접근 정책과 원본 시트 공유를 강화하는 별도 작업이 필요하다.


### 2026-10-28 최종 CI/배포 확인
- 감사 로그/보호 코드 포함 소스 커밋 d2c0b78877adfb018639e268bed354de30db34ba에 대한 Pages Actions run 40549943188: status completed, conclusion success, head_sha가 소스 커밋과 일치함. deploy-pages 단계 및 공개 mental-diagnostics.js 파일 HTTP 스모크 테스트 성공.
- 자동 합성 데이터 테스트: 브라우저 ID/역할 유지 및 원문 비기록, 진단 큐 서버 ACK, 비어 있는 서버 조회로부터 로컬 기록 보존, 서버 재조회 revision 불일치 시 pending 유지, 편지 저장 검증 뒤 아내 점수 유지 통과. 문법 검사 mental.js/mental-diagnostics.js/bridge-client.js/Code.gs 통과.
- 실제 Apps Script 배포 및 운영 MENTAL_AUDIT_LOG 생성, 아내·남편 실기기 2대의 동기화/로그 교차 검증은 미완료. 성공으로 오인 금지. 사용자의 실기록은 테스트 목적으로 변경하지 않음.


## 36. 2026-10-28 — 기기/서버 충돌의 원본 이중 보관과 사용자 선택 병합

### 사건과 안전 요건
- 실서버 2026-10-27 날짜에 저장 거절 SERVER_SAVE_CONFLICT / CLIENT_CLOUD_SAVE_CONFLICT가 발생한 것으로 확인. 당시 Windows Edge에서 165자 메모 로컬 저장 성공 이벤트가 있었으나 원본 MENTAL_LOG의 동일 날짜 메모는 5자. 남편 휴대폰의 기록과 서버의 기록은 같아도 아내 기기에서 기록이 아직 서버에 반영되지 않았다면 다른 기기에는 표시될 수 없었다.
- 실서버 MENTAL_LOG와 기존 Google Sheets 내용을 자동 보정·삭제·덮어쓰지 않는다. 이전 미전송 원본이 남았을 수 있는 Windows Edge 브라우저 사이트 데이터는 삭제 금지.
- 저장 충돌이 나면 사용자에게 몰래 서버값 또는 로컬값을 일괄 택하거나 날짜를 지우지 않는다.

### 클라이언트 설계 / 주요 파일
- mental.js: 기존 단일 임시 conflict 변수 대신 날짜별 conflicts 객체와 전용 로컬 저장 키 yuha_mental_recovery_conflicts_v1. 별도 안전 스냅샷 키 yuha_mental_recovery_conflict_snapshots_v1은 두 완전한 JSON 원본(기기/서버), 대상 날짜, 서버 revision을 보관한다. 기존 기기 원본, 서버 원본, 일반 로컬 기록, 미전송 큐를 보존한다. 브라우저 탭 재접속/PIN 해제 후 복원된다.
- 충돌이 탐지되면 registerConflict가 즉시 스냅샷 기록 및 상태 저장. 기기 저장소 실패 시 storageOkay=false로 기록하고 충돌 해결 및 서버 저장을 중단한다. 원본 삭제, 캐시 초기화, resetServerData 호출 금지.
- 충돌 날짜별 비교 UI: 7개 점수, 메모, 개인시간, 개인시간 유형, 미룬 기본욕구, Context, 남편 편지 묶음(본문/봉인/열람 상태)의 실제 서로 다른 필드마다 기기 또는 서버 원본을 명시적으로 선택해야만 저장 버튼 활성화. HTML 출력은 이스케이프하며 원문은 PIN 이후 해당 기기에만 표시. 긴 메모는 스크롤 가능한 본문으로 보여준다.
- 사용자 승인 후에도 추가 로컬 스냅샷을 남기고, 선택한 값만 merged entry로 구성한다. 메모를 선택한 경우 선택하지 않은 점수/편지를 건드리지 않는다. 모든 선택이 끝나지 않았거나 저장소 오류, 서버 미연결, 백엔드 스키마 v5 미만이면 전송 금지. 양쪽 원본 다운로드 JSON 기능 제공.
- 이미 보류된 다른 날짜 기록은 계속 전송할 수 있으나 충돌 날짜는 사용자 선택 전에 강제 재전송하지 않는다. 개별 날짜가 여러 개 충돌할 때도 각각 독립적으로 보존/표시한다.
- pending에 resolution (confirmed=true, serverRevision, originalLocal)을 넣고 앱 종료 후에도 보존. 사용자 승인 이후 서버가 또 바뀌면 이전 병합안을 강제 적용하지 않고 originalLocal을 복원해 현재 서버 버전과 다시 비교한다. readback 성공과 서버 archive ACK 두 개가 모두 확인될 때만 pending 및 conflicts를 삭제한다.
- 기존 localIsRicher/로컬 보호, 기존 검수된 위로 1,000개, 체크리스트/수면/API URL과 화면 전반은 변경 없음. mental.css에는 모바일 320px부터 작동하는 충돌 필드 양쪽 비교 카드와 터치형 버튼만 추가. index.html 자산 버전은 20261028-conflict-resolve2.

### Apps Script v5 원본 보관 프로토콜
- GitHub apps-script/Code.gs의 getMentalMonth가 schemaVersion: 5를 반환(서버 월 조회 진단 로그도 schema=5). 이전 backend schema 4에서는 충돌 병합 전송을 금지하며 원본을 계속 기기에 보존한다.
- syncMentalEntry가 사용자가 명시한 resolution을 받으면 ScriptLock 하에서 *현재 서버 revision이 사용자가 확인한 revision과 같은지* 확인한다. 불일치면 기존 conflict 응답, 기존 원본 무변경.
- revision 확인 후 mentalArchiveResolvedConflict_가 기존 활성 스프레드시트에 MENTAL_CONFLICT_ARCHIVE(8열)를 추가하고 서버 원본 JSON, 기기 원본 JSON, 반영할 병합본 JSON, 익명 기기 ID, 날짜, 서버 revision을 한 행으로 먼저 append/flush. 이 보관이 예외 또는 실패라면 MENTAL_LOG를 쓰지 않는다.
- 양쪽 원본을 저장한 뒤 MENTAL_LOG 최신 버전으로 갱신하고 audit SERVER_CONFLICT_ARCHIVED/SERVER_SAVE_ACK를 남긴다. 병합 결과가 서버와 동일하여 갱신이 불필요한 경우도 양쪽 원본은 선보관한다. 수신 결과의 conflictArchived=true와 별도의 getMentalMonth readback revision/내용 검증이 일치해야 최종 클라이언트 성공.
- MENTAL_CONFLICT_ARCHIVE에는 매우 민감한 **실제 원문이 포함**되므로 기존 MENTAL_LOG와 동일한 개인정보 수준으로 스프레드시트 공유 권한 및 접근 보호가 필요. 공개 GitHub/진단용 MENTAL_AUDIT_LOG에는 원문을 기록하지 않음.
- GitHub Code.gs 커밋은 현재 운영 Apps Script 자동 반영이 아니다. 기존 프로젝트의 Code.gs 교체→배포 관리→기존 웹앱 수정→새 버전 업데이트 필수. 변경 전의 정상 schema 4 감사 로그/기존 사용자 원본 시트는 보존. 신규 버전 배포 후 실제 schemaVersion 5 확인.

### 검증 / 남은 일
- tests/mental-diagnostics.test.js에 합성 데이터 테스트 추가: 서로 다른 165자/짧은 메모 각각 보존, 필드별 선택 병합, 서버 archive ACK 누락 시 pending 유지, 서버 추가 변경 중 새 충돌시 localOriginal 복원, 브라우저 재진입 후 충돌 양 원본 복원, 구버전 백엔드에서 저장 중단. 기존 디바이스 로그/로컬 보호/저장 readback 테스트도 유지.
- GitHub Actions는 front JS + Apps Script 문법 및 합성 테스트 후 Pages deploy. 최종 커밋/워크플로 conclusion은 배포 실행 결과를 별도 확인한 뒤 보고.
- Apps Script 실제 v5 운영 배포, 새 MENTAL_CONFLICT_ARCHIVE 라이브 생성, Windows Edge에서 과거 2026-10-27 실기기 충돌 해결, 아내/남편 휴대폰에서 복구 후 동일 자료 조회는 **미검증**. 사용자가 값을 승인하지 않는 한 실제 Sheets 사용자 데이터를 변경하지 않는다.


### 2026-10-28 충돌 복구 테스트와 GitHub Pages 배포 검증
- CI 파일 tests/mental-server-conflicts.test.js를 새로 추가. Google Apps Script SpreadsheetApp/LockService를 **가상화한 DB**에서 클라이언트 승인 resolution을 수신한 경우 양쪽 원본을 먼저 MENTAL_CONFLICT_ARCHIVE에 쓰고 MENTAL_LOG를 저장하는 순서를 확인.
- 구체 테스트: (1) 실제 서버 레코드 덮기 전 서버 원본과 기기 원본 스냅샷, (2) 서버 revision mismatch는 기록 변경 없이 충돌 반환, (3) 보관 시트 append 실패는 활성 서버 기록 미변경, (4) 사용자 선택 결과가 서버 원본과 같아도 양 원본 아카이브, (5) getMentalMonth 스키마 5 반환.
- tests/mental-diagnostics.test.js: per-browser 진단 식별/원문 비기록, 서버 조회 병합 보호, 불일치시 미전송 큐 유지, 편지 ACK 보호, 필드별 선택 병합, 서버 archive ACK 없을 때 보류, 재차 충돌시 원본 복귀, 새로고침 이후 원본 재로딩, 구버전 Apps Script 덮어쓰기 차단. 기존 실사용 MENTAL_LOG는 테스트에서 사용하지 않았다.
- 워크플로에 위 두 합성 테스트와 Code.gs/프론트 JS 구문 검사를 포함. GitHub Pages 작업이 성공해도 Apps Script 운영 웹앱 배포·실기기 검증과는 엄격히 별도로 기록한다.


## 37. 2026-10-28 — 아내 Edge 168자 메모 서버 누락 및 남편 단말 오래된 5자 캐시 처리

### 실제 사건 (실데이터 직접 확인 및 복원)
- 사용자가 2026-10-27 날짜의 회복 메모 원문 전체(줄바꿈 포함 168자)를 제공했으나, 실운영 Google Sheets의 MENTAL_LOG 9행 B열에는 "아기가 아" 5자만 저장돼 있었다. 점수 7개는 채워진 상태, 남편 Samsung Internet은 서버 5자 메시지를 조회하고 있었다.
- 사용자가 전체 메모를 작성했다는 Edge 로컬 상태는 연결 커넥터가 아닌 당사자 진술과 기존 Edge CLIENT_MEMO_LOCAL_WRITE 165자 로그로만 검증 가능. 원문을 168자로 제공한 내용과 과거 로컬 로그 글자수 차이는 조사했으나 동일성은 보장할 수 없으므로 새 원문은 사용자 제공 내용으로 명시.
- 실운영 원본 전체 Google Sheets의 Drive 백업 사본을 별도 생성, ID 1sq-a-QnUOu6YOAP9zG5BWFt841fPGBckPjgkuffe85w. 운영 시트 MENTAL_LOG 9행 B열의 전체 이전 JSON을 실조회하고 서버 revision 및 5자 메모 검증 후, 정확한 B9 JSON 일치에 한해 findReplace(matched=1)로 memo만 원문 168자로 복구. C9 revision UTC 갱신. 수정 후 JSON 재조회를 통한 다른 점수/편지/태그 등 모든 필드 원형 보존과 168자 저장 성공 검증. 이 직접 수리는 Apps Script syncMentalEntry 호출이 아니며 새로운 운영 자동 복구 기능으로 오인하지 말 것.
- MENTAL_AUDIT_LOG에 메모 원문/점수/PIN 없이 SERVER_MANUAL_MEMO_REPAIR 이벤트, 기존 5자→168자 전환, 사용자 제공 텍스트 기반, 전체 백업 완료 메타데이터만 별도 저장. MENTAL_CONFLICT_ARCHIVE는 서버 v5 충돌 승인 시에만 만들어지는 구조로 이번 수리에서 생성하지 않음.

### 회귀 버그: 짧은 로컬 캐시가 복구된 긴 서버 메모까지 가림
- 이전 localIsRicher는 문자열 길이와 상관없이 메모가 다르면 항상 local richer로 판정. 남편 단말에 예전 5자 로컬 메모가 있는 상태에서 서버를 168자로 고쳐도 여전히 5자가 보이는 치명적인 표시/병합 결함.
- mental.js mergeCloudMonth에서 기기 메모가 짧고 서버 메모가 더 길며 다른 모든 논리 필드(scores, offDutyMinutes, offDutyType, basicNeedsDelayed, contexts, husbandLetter, status, openedAt)가 동일한 경우에만 '복구된 더 긴 서버 메모' 우선 적용. 적용 전에 클라이언트 내부 CONFLICT_HISTORY 키에 짧은 기기 원본·더 긴 서버 원본 전체 복사본 기록을 성공시키고 진단 메타데이터 CLOUD_LONGER_MEMO_APPLIED를 남김. 기록 보관 실패 시 서버 메모로 자동 교체하지 않고 기존 기기 원본을 보호함.
- 그 반대인 기기 메모가 더 풍부하거나 서버와 일부 필드 충돌이 있을 때는 계속 기기 로컬 보호 + 날짜별 충돌 비교 UI를 표시. 특히 서버에 7개 점수가 이미 있더라도 보호된 로컬 메모가 서버보다 풍부하면 매월 조회 시 수동 복구를 위한 날짜별 pending/conflict를 생성한다. 서버 revision이 오래된 pending도 재조회 시 먼저 충돌 확인. 클라우드의 전체 레코드가 pending과 정확히 같으면 검증 성공 후 미전송 큐를 안전하게 해제한다.
- 캐시 버전은 index.html의 mental.js?v=20261028-memo-repair3으로 갱신.
- 테스트 tests/mental-diagnostics.test.js: 7/7 점수가 있는 서버에서 로컬의 긴 메모를 보호해 충돌 UI로 등록, 오래된 nonempty revision 충돌 감지, 이미 서버에 있는 같은 데이터의 pending 해제, 남편 단말의 5자 stale 캐시보다 168자 서버 메모 표시와 기기 원본 자동 보관, 점수가 다른 경우에는 자동 프로모션 금지.
- 웹앱 실제 남편 기기 브라우저의 화면 재확인은 아직 수행하지 않았으므로 GitHub Pages 배포 완료와 분리해 결과 보고할 것.


### 2026-10-28 최종 로그 보강 / 개인정보 보호 유의
- CLIENT_CLOUD_READ_MERGED에 각 날짜의 서버 memoLength, CLIENT_CLOUD_LONGER_MEMO_APPLIED에 기기 캐시 길이(count)와 복구된 서버 메모 길이(memoLength), CLIENT_CLOUD_LOCAL_DIVERGENCE에 서버·기기 메모의 길이만 기록. 기록의 실제 문장, PIN, 실제 점수 값은 진단 로그에 절대 기록하지 않는다.
- 코드 배포 자산 버전 mental.js?v=20261028-memo-repair4. 기존 Apps Script schemaVersion=5 유지, 추가 서버 배포 불필요.
- 테스트 데이터는 공개 저장소에 개인 회복 메모 원문을 복제하지 않는 합성 텍스트만 사용한다. 현재 main 코드는 합성 예시로만 QA. 과거 코드 객체 또는 CI 캐시에 개인 내용이 남는 위험을 낮추기 위해 main 커밋 이력 중 노출 위험이 있었던 구간을 제외하고 보존된 최종 트리로 재구성함. 원격의 고립된 과거 Git 객체나 배포 캐시까지 물리적으로 삭제됐다고 단정하지 말 것.
- 사용자가 실제 남편 휴대폰에서 앱을 다시 열어 PIN 인증한 뒤 CLIENT_CLOUD_LONGER_MEMO_APPLIED 또는 CLIENT_CLOUD_READ_MERGED(memoLength=168) 로그가 수집되는지 확인할 것. 원본 파일 복구 완료와 각 단말의 화면 실제 갱신 성공은 별도 단계로 보고할 것.

## 38. 2026-10-30 — 공감 문장 기능 철회, 편지 좋아요(♥ 1), 연결 안내 진행 UI로 통합

### 사용자 요청 / 실제 수정
- 기존 오늘, 마음에 닿는 한마디 기능의 콘텐츠가 의미 없다는 평가로 폐기. mental.js의 dailyComfortHTML 및 셔플·렌더 호출 제거, mental.css의 comfort-card 스타일 제거, index.html의 외부 인용 라이브러리 스크립트 제거. JS 라이브러리와 라이선스 정적 파일은 저장소 삭제 및 Pages 번들 제외. 관련 자동 문장 검수·배포 smoke 검사 제거, 다시 유입되지 않게 CI 차단 검사 추가. 옛 문서의 1,000개 문장 설명은 구 기능 변경 이력일 뿐 현재 제공 사항 아님.
- 편지 읽기 UI: 봉투를 개봉한 경우에만 편지지 하단에 미반응 ♡ 좋아요 표시, 클릭하면 ♥ 1으로 변경해 1회 반응. 선택 후 중복 클릭 방지. 아직 봉인된 편지/편집 중에는 노출하지 않음. 새 편지를 봉인하면 이전 좋아요 초기화.
- 기존 회복 기록 JSON에 husbandLetterLiked boolean 추가. 과거 필드 누락은 false 처리. 기기 저장/미전송 큐/원본 충돌 스냅샷/동일성 검증 및 원본 비교에서 새 필드 유지. 점수/메모/편지 본문 보존.
- Apps Script Code.gs v6: mentalValidateEntry_ liked 검증(편지 열림 이후만 true), getMentalMonth schemaVersion 6, letterAction like 허용. 현재 같은 편지를 읽었다는 조건을 확인하고 기존 점수, 메모, 태그, 열람 기록을 덮지 않는 별도 편지 전용 원자적 좋아요 처리. 봉투 열기 직후 좋아요 시 opened+like 처리 지원, 새 편지는 liked=false. 서버에 없는 편지에 대한 오래된 하트는 충돌 반환.
- 백엔드 v5에서 ♥ 1 누르면 로컬 및 pending에 저장하지만 서버 업로드는 중단하고 v6 지원 확인 전 성공 처리하지 않음. 운영 Apps Script 기존 배포의 새 버전 업데이트 후 다른 기기에서도 좋아요 조회 가능.
- 기기 간 저장 확인: 일반 연결·미전송 배너를 본문에서 제거, 서버 연결 오류/충돌은 기존 우상단 showAppProgress 진행 UI로 이동. 필수 원본 복구 작업 버튼은 별도 소형 액션 섹션에 남겨 복구 기능 유지. 편집 하단의 장문 저장상태 시각 요소는 접근성 스크린리더용으로만 유지.
- index.html의 mental.js/mental.css 자산 캐시 키 20261030-heart-progress1. 기존 데이터/로그/원본 스프레드시트/API URL/PIN 및 다른 탭은 변경하지 않음.

### 자동 검증 및 운영 분리
- tests/mental-diagnostics.test.js: 열람 후 미선택 ♡ 좋아요, 클릭 후 ♥ 1, v5 좋아요 pending 보존, v6 좋아요 저장+서버 재조회 검증, 기존 일지 메모 보존, 콘텐츠 연결 배너 제거. 기존 동기화 데이터 유실 회귀 테스트는 유지.
- tests/mental-server-conflicts.test.js: v6 capability 및 liked 편지 전용 서버 저장 검증, 다른 편지에 오래된 하트가 적용되지 않도록 충돌 차단. 기존 원본 아카이브 테스트 유지.
- Pages 배포가 완료되어도 실제 Apps Script v6 서버 배포는 별도로 사용자가 기존 배포를 수정해야 함. 두 기기 실사용 읽음+좋아요 동기화 검증도 배포 뒤 필요하며 자동 테스트 성공과 혼동하지 말 것.

## 39. 2026-10-30 — 아내 회복 프로그레스바 불러오기/저장 구분

- 사용자 요청: 아내 회복 탭 우상단의 불러오는 중과 저장 완료가 시각적으로 동일해 서버 상태를 오인하게 만들던 문제 수정. 색과 문구로 조회 미완료·완료·저장 검증을 분리한다.
- index.html 상단 공용 showAppProgress에 mental 전용 상태 loading(서버 불러오는 중, 주황색, '…', 추정 진행만, 실제 100%/체크 표시 없음), pending(서버 기록·저장 미확인, 주황색, '대기', 고정 저충전 바, 사라지지 않음), loaded(서버 월별 GET 완료, 파란색, '불러오기 완료', 100%, 녹색 체크 없음), done(서버 SAVE ACK+GET 재조회 검증 후 녹색 체크, '저장 완료')를 도입했다. 실제 쓰기 중 busy는 기존 별도 상태를 유지한다.
- design.css 최종 헤더 override 뒤에 data-source='mental' && data-state별 CSS를 추가해 77px 헤더에서도 색 구분. 불러오는 중/미확인 주황(#d78311/#ffc15e), 조회 완료 파랑(#409bd0), 진짜 저장 완료는 기존 녹색. 시각 외 aria-label, 퍼센트 라벨/설명도 상태별 분리.
- mental.js progressViewState(): 잠금 PIN 미입력, 서버 연결 미확인/오류, 대상 월 미조회, 로컬 저장 오류, pending 또는 conflicts/보호 날짜가 있으면 pending 주황. 조회 중이면 loading 주황. 서버 GET 완료 + 이상 없음은 loaded 파랑. 쓰기 중 busy, 서버 재조회까지 검증했으며 미확인 날짜가 없을 때만 done 녹색. 데이터 또는 원본 저장 동작은 변경 없음.
- 탭 이동 시 mental 프로그레스바만 숨기고 다른 탭의 진행 상태는 독립 유지. 짧은 네트워크 완료 직후에도 mental 탭에 있으면 현재 실제 서버 상태로 복귀한다. index.html mental.js / design.css 캐시 키 20261030-amber-load-v2.
- tests/mental-diagnostics.test.js에 PIN 미해제, 서버 아직 안 읽음, 읽는 중, 월 조회 완료, 미전송 로컬 기록, 서버 쓰기 중, 연결 끊김, 색상별 텍스트/CSS 회귀 테스트 추가.
- Apps Script Code.gs는 이번 건에서 변경하거나 재배포하지 않는다. GitHub Actions의 syntax + 합성 테스트 + Pages 게시 성공이 있어야 완료로 보고한다. 실제 삼성 인터넷/Edge의 현재 화면 노출은 사용자 기기에서 추가 확인 필요.


## 40. 2026-11-04 — 수면 시간 입력 시작→종료 자동 추천 및 최소 30분 연동

- 사용자 요구: 수면 입력에서 앞 시간(시작)을 변경했을 때 뒤 시간(종료)이 예전 08:00 또는 고정 기본값에 머무르지 않고, **최소 30분 이후**를 제안·연동. 종전의 기본값 및 이미 입력한 유효한 시간은 유지.
- index.html에서 수면 모달 공통 시간 추천 로직을 추가했다. sleepMinutes 인근 SLEEP_FOLLOWUP_MINUTES=30, SLEEP_FOLLOWUP_FIELDS/SLEEP_PREVIOUS_FIELDS, sleepClockPlus, sleepFollowupValid, suggestedSleepTime. 적용 범위는 **입실→실제 잠듦, 1차 낮잠 시작→종료, 2차 낮잠 시작→종료**. 또한 2차 낮잠 시작을 새로 선택할 때에는 1차 낮잠 종료 30분 후가 기본 추천.
- 편집 팝업 열기: 기존 종료 시간이 앞 시간보다 적어도 30분 뒤면 기존 값을 그대로 제시. 비어 있거나 30분에 못 미치면 앞 시간+30분으로 time input을 미리 선택. 연결할 앞 시간도 없으면 기존 고정 기본값(입실 19:30, 잠듦 20:00, 낮잠 12:30/14:00, 2차 15:00/16:00, 기상 06:30)을 유지. 작은 안내로 예상 적용 시간 안내. 사용자가 저장하기 전까지 제안만 표시하고 시트/캐시는 변경하지 않음.
- **시작 시간을 실제 변경·저장하는 순간**, 저장돼 있던 종료 시간이 30분보다 이르거나 역전되는 경우에만 종료 시간을 start+30분으로 자동 보정하고 둘 다 기존 수면 필드 편집 큐(queueSleepEdit)를 통해 로컬 저장 및 서버 자동 동기화. 기존 종료 시간이 이미 적절하면 건드리지 않는다. 해당 날짜/필드 외 다른 수면 기록은 변경하지 않는다. 사용자가 종료시간을 직접 선택하는 것은 계속 가능. 2차 낮잠의 기존 선후관계(1차 종료 이후) 및 최대 6시간 검증 유지.
- 입실→실제 잠듦에서는 **자정 넘어가는 시각**을 허용(23:50 시작 → 00:20 실제 잠듦). 단 08:00 시작/07:00 종료를 23시간짜리 정상 기록으로 오인하지 않도록 밤 18:00 이후 시작, 다음날 새벽 06:00 이전 종료일 때만 자정 전환으로 허용. 낮잠은 같은 날짜에서만 자동 추천.
- design.css의 sleep-modal-time-hint 스타일 추가. index.html에서 design.css 참조 캐시 키 20261104-time-link1로 갱신. Apps Script 서버나 SLEEP_LOG 원본 행/점수 계산, 체크리스트, 아내 회복 관련 코드는 무변경. 기존 기록에 대한 마이그레이션/일괄 덮어쓰기는 없음.
- tests/sleep-time-link.test.js에 순수 헬퍼 + 실제 수면 모달 편집 경로를 VM으로 테스트: 08:00→08:30 제안, 시작 수정 시 기존 08:00 종료 자동 08:30, 기존 09:45 종료 보존, 23:50→00:20 밤잠, 2차 낮잠 순서 보존, 기존 디폴트 유지, 종료 의도적 삭제 보존, index.html 내부 JS 문법. CI GitHub Pages workflow의 검증 단계에 편입.
- 사용자 실제 기기 시간 선택 모달 렌더·터치 동작은 GitHub Pages 배포 성공과 별개로 현장 확인 대상.

## 41. 2026-11-04 — 수면 탭 월별 평균/서머리와 소아 수면 학술 근거 기반 자동 해석

- 사용자 요청: 유하 수면 기록 탭에서 특정 월의 평균과 서머리를 확인하고, 형식적인 칭찬이 아닌 소아 수면 의학·육아 학술 근거에 기반한 종합 평가 의견을 자동 제공. 단, 실제 의사의 진료 또는 질환 진단으로 표시하지 않는다.
- 신규 독립 프론트 모듈 `sleep-monthly.js`가 `window.YuhaSleepMonthly.buildMonthlySummary` 제공. 완성된 하루만 24시간 총수면 평균에 포함, 밤잠·낮잠·입실→잠듦·실제 취침 시각·기상 시각은 각각 유효 관측치 수와 함께 계산한다. 미입력 또는 일부 기록을 0분으로 간주하지 않는다. 기준 날짜는 기상 날짜로, 전날 입면+당일 기상으로 밤잠을 계산하고 당일 낮잠을 더하는 기존 getSleepQuality 규칙을 재사용한다. 월 첫째 날의 전월 말 밤잠도 포함 가능. 미래일은 월별 완료율의 분모에 넣지 않는다.
- 각 날짜에 sleepRecommendation(date)를 적용해 연령별 24시간 수면 권고(4~11개월 12~16시간, 1~2세 11~14시간, 3~5세 10~13시간) 충족/미달/초과 일수와 평가 가능한 날의 비율 산출. 생년월일 미확인/권고 미지원 시 자동 적정 여부 평가 유보. 기존 getSleepQuality의 의학적으로 미검증된 가중 참고 점수는 임상 적정 판정의 근거로 사용하지 않는다.
- 수면·기상 평균은 자정을 지나는 시각에 단순 산술 평균을 쓰지 않는 원형(circular) 평균, 리듬 차이는 원형 평균을 기준으로 한 중앙 절대편차. 문헌에 근거하지 않은 수면·기상 변동 정상/비정상 임계값이나 특정 취침 시각만으로 질병 판정하지 않는다. 입실→실제 입면도 보호자가 기록한 간격이지 수면검사로 측정한 임상 잠복기가 아니다.
- 종합 자동 해석은 총수면 완성 자료가 0일 또는 5일 미만이면 표본 부족으로 판단을 유보하는 앱의 보수적 표시 규칙을 적용한다(의학 공식 최소 표본 수 아님). 5일 이상에서는 권고 범위 충족/미달/초과의 실제 일수를 제시하고, 반복 미달 또는 초과 여부에 따라 관찰 및 수면 기회·일정한 취침 루틴 점검 방향을 제시하되 의학적 질병 진단은 하지 않는다. 입면·기상 규칙성은 최소 4일씩, 입실~잠듦 평균은 3일 이상일 때만 기술통계를 보여준다. 월 전후반에 각 4일 이상 완성 기록이 있으면 변화량(분) 설명 추가.
- 소아청소년과 관찰 관련 신호: 밤중 잦은 각성, 지속되는 코골이/호흡 이상, 낮 동안 과도한 졸림이나 행동 변화는 앱에서 측정하지 않으므로, 이런 증상이 반복되는 경우 수면 일지와 함께 소아청소년과에서 평가할 수 있다고 안내한다. 수면 시간만으로 수면호흡장애, 수면 질, 건강/발달 지연을 판정하지 않는다.
- UI: index.html 수면 탭의 월간 달력/기존 요약 아래에 #sleepMonthlySummary 카드 추가, 총수면·밤잠·낮잠 평균, 평균 취침/기상, 입실→잠듦, 기록 완성률, 월령별 권고 일수, 종합 의견, 연구/산식 출처 펼침. design.css 모바일 2열, 넓은 화면 3열 반응형. 월 이동·서버 월 조회 완료·시간 입력 갱신 시 재집계. 모든 데이터는 기존 메모리 캐시/수면 DB에서 읽기만 하며 Google Sheets, Apps Script, 데이터 원본은 변경하지 않는다.
- 실제 근거: AASM 2016 수면 권고 합의 https://pmc.ncbi.nlm.nih.gov/articles/PMC4877308/ ; WHO 2019 영유아 24시간 활동/수면 https://www.who.int/en/news/item/24-04-2019-to-grow-up-healthy-children-need-to-sit-less-and-play-more ; 수면 규칙성 서술 검토 https://pubmed.ncbi.nlm.nih.gov/35014925/ ; AAP 소아 수면무호흡 신호 https://www.healthychildren.org/English/ages-stages/baby/sleep/Pages/Sleep-Apnea-Detection.aspx . WHO 권고 근거의 질은 일부 영역에서 낮으므로 집단 권고를 개별 질환 진단으로 과장하지 않는다.
- 사용자 직전 요청의 시간 연동은 이전 섹션 40의 `index.html` SLEEP_FOLLOWUP_MINUTES=30 및 모달 기본 추천/저장 연동으로 이미 반영됨. 이번 월간 UI 때문에 기존의 기본값이나 SLEEP_LOG 원본을 변경하지 않는다.
- 신규 테스트 tests/sleep-monthly.test.js: 완성날 분모, 누락 기록, 권고 판정, 자정/월경계, 오늘까지 집계, 근거 링크, 월간 카드 DOM 실제 렌더, 실제 시간 모달 +30분 시각 추천. .github/workflows/pages.yml에 sleep-monthly.js 배포 번들 및 Node 문법/테스트 등록. 2기기 실제 연결 화면 QA는 배포 CI 성공과 별도.


## 42. 2026-11-04 — 수면 시각 입력: 어제 같은 필드 우선, 불일치 시에만 30분 보정

- 요청한 우선순위는 오늘 이미 기록한 유효 시각 > 어제 같은 필드의 실측 기록 > 오늘 시작 시간 +30분(어제 값과 불일치) > 고정 기본값. 예: 어제 1차 낮잠 종료 14:25, 오늘 시작 12:30 → 오늘 종료 입력 추천 14:25. 오늘 시작 14:25 → 어제 종료와 겹치므로 14:55로 보정. +30분을 항상 쓰는 기본값으로 취급하지 않음.
- index.html의 suggestedSleepTime(row,field,dateKey)에서 yesterdaySleepRecord(dateKey)로 전날 같은 항목 값을 참조한다. current valid actual time is preserved. 어제 종료 시각이 오늘 시작보다 최소 30분 뒤이고, 낮잠 6시간 이내/입실→입면 3시간 이내이면 먼저 추천한다. 어제 값이 없거나 시작과 겹치거나 지나치게 차이 나면 start +30분으로 되돌아간다. 전날 기록도 오늘 시작도 없으면 기존 고정 기본값을 유지한다. 기상·첫 낮잠 시작·입실 등 전날 같은 필드가 있는 경우도 어제 시각을 우선 참조한다.
- 시작 시각을 실제 변경·저장할 때에는 오늘의 이미 유효한 수동 종료값을 바꾸지 않는다. 오늘 기존 종료 시각이 시작과 역전/불합리하면 전날 실제 종료 시각이 유효한지 먼저 확인하여 보정하고, 그렇지 않을 때만 +30분. 오늘 종료 항목이 아직 비어 있으면 시작만 저장하고 종료를 임의 생성하지 않는다(사용자가 종료 모달에서 어제 값을 확인하고 저장). 정상 데이터의 일괄 덮어쓰기나 시트/Apps Script 수정 없음.
- 자정 넘기는 밤 입면은 허용하되 말이 안 되는 오전 08:00 시작/07:00 종료를 23시간으로 취급하지 않는다. 2차 낮잠은 1차 종료 이후 입력하는 기존 검증을 유지. 모달 힌트가 어제 실제값 추천과 어제 기록이 맞지 않는 경우의 30분 보정을 명확히 구분하여 안내한다.
- tests/sleep-time-link.test.js에서 14:25 전일 종료 추천, 오늘 14:25 시작 시 14:55 보정, 전일 오전 기상 기본값, 수동 실제 종료 보존, 새 시작 변경 시 어제 기록 반영, 종료 공란 시 잘못된 자동 저장 방지, 월 경계(11월 1일 → 10월 31일) 확인. GitHub Actions Pages 파이프라인에 반영.


## 43. 2026-11-11 — 수면·아내 회복 히스토리 XML 다운로드

- 요청: 두 탭에 `XML 기록 추출` 버튼. 누르면 `전체 히스토리` 기본 선택, `특정 월` 라디오와 월 선택 입력이 있는 팝업. 전체/월별 하나의 UTF-8 `.xml` 파일로 추출. 월별 파일명에는 선택 월 포함.
- 설계: public `history-export.js`에는 개인 데이터, API URL, PIN, 시트 원문이 없음. 버튼을 누를 때만 브라우저에서 기존 Google Apps Script `getSleepMonth(year,month)` 또는 PIN-인증 `getMentalMonth(pin,year,month,diagMeta)`로 월별 조회. `XML` 생성과 다운로드는 브라우저 Blob URL로만 수행하며 새 원격 저장·서버 전송·제3자 분석 서비스 업로드는 없음. 기존 Apps Script 재배포 불필요. 읽기 API는 기존 내부 진단 로그는 작성할 수 있으나 기록 본문에 쓰기 요청은 하지 않는다.
- 전체 범위: 수면은 birthDate 월(일반적으로 2025-03), 아내 회복은 초기 보수적 기준 2025-03부터 오늘의 현지 월까지. 현재 기기의 캐시에 더 이른 월이 있으면 시작일 앞당김. 월별 조회는 선택한 월만. 서버 API에 전체 조회 엔드포인트가 없어서 `history-export.js`는 월별 요청을 최대 3개 동시 처리하고 진행률을 팝업에 표시한다.
- XML schema `yuhaCareHistory` v1: category/scope/complete, exportedAt, period, source mode + failedMonths, `context`(아이 생년월일/기준일 정의·회복척도), `fieldDefinitions`(항목명·단위), 날짜별 `record`에 `serverVersion`, `deviceVersion`, `pendingChanges`, `conflictVersions`를 중복 날짜 없이 중첩한다. 수면 분석은 전날 asleepTime + 당일 wakeTime + 낮잠을 이해할 수 있도록 명시한다. 회복 점수는 주관적 자기보고이며 메모, 편지 및 좋아요 상태를 원문 보존. XML 이스케이프 &amp; &lt; &gt; &quot; &apos; / invalid control characters sanitization. 데이터 타입 숫자, 불리언, null, 배열, 객체 구분.
- 사용자 기기의 미전송 수면 편집 큐, 회복 pending 및 원본 충돌, 보호된 서버원본 정보도 XML에 포함. 다른 기기에만 남아 서버 업로드되지 않은 기록은 현재 기기에서 가져올 수 없다. 같은 날짜의 서버/기기 버전은 합산되지 않도록 `reviewVersions` 플래그와 XML 해석 설명을 제공한다. `complete=true`는 요청 월의 서버 조회가 모두 성공했음을 의미할 뿐 pending/conflict가 없음을 보증하지 않는다.
- 서버 조회 실패 월 발생 시 자동 정상 다운로드를 막고 오류 월을 표시한다. **사용자가 별도로 `부분 기록만 다운로드`를 선택하면** 포함된 서버/기기 정보로 `complete=false` 및 failedMonths가 명시된 XML을 만든다. 백그라운드 저장/자동 충돌 해결/덮어쓰기를 하지 않는다.
- 아내 회복에서 PIN 잠금 해제 후에만 추출 버튼 노출. export 함수를 호출할 때마다 `unlocked && cloudEpoch===시작 epoch && cloudCode` 확인하며, 잠금 또는 세션 교체 후 다운로드 차단. XML에는 PIN/앱 secret/기기 감사로그 포함하지 않는다. 그러나 **개인 기록·편지가 포함된 평문 XML**이므로 파일 유출에 유의해야 한다.
- UI: index.html 수면 헤더 버튼, mental.js 회복 액션 옆 버튼, 공용 history-export.js 팝업, design.css 반응형 스타일, index.html 캐시무효화. 기존 수면·회복 동기화 및 히트맵 코드는 변경하지 않음.
- 테스트: tests/history-export.test.js는 XML 인코딩·복수 버전·미전송·충돌·부분·범위 확인, CI Python xml.etree.ElementTree 실제 파싱. tests/history-export-ui.test.js는 전체 기본/월별 한 달 조회/부분 다운로드 명시 승인/PIN 거부. 기존 모든 JS·수면·회복 자동 테스트와 Pages 검증 통과 확인 후에만 배포 완료 보고. 실제 휴대폰 다운로드 UX는 자동 테스트만으로 보장할 수 없음.


## 44. 2026-11-11 — XML 히스토리 추출에 기간 지정 프리셋 도입

- 사용자 추가 요구: 기존 **전체 (기본 선택)** / **특정 월** 외에 **기간 지정** 옵션. 기간 지정 UI에는 **이번 년도만**, **최근 1년**, **최근 6개월**, **최근 3개월**, **직접 지정** 프리셋을 제공한다. 프리셋을 누르면 시작/끝 `input[type=date]`가 채워지고 임의 수정 가능. 입력을 수동 변경하면 activePreset은 custom이다. 범위/프리셋 변경 시 이전 불완전 다운로드 버튼과 재다운로드 결과를 폐기한다.
- 오늘은 실행하는 브라우저의 현지 날짜. 올해 프리셋은 해당 년도 1월 1일 ~ 오늘. 최근 12/6/3달은 현지 오늘 날짜를 기준으로 달력상 N개월을 거슬러 올라가 1일을 더한 날짜 ~ 오늘(양 끝 날짜 포함). 예: 2026-11-11 기준 최근 1년 2025-11-12~2026-11-11, 최근 6개월 2026-05-12~2026-11-11, 최근 3개월 2026-08-12~2026-11-11. 달력 월말 및 윤년일을 처리하도록 UTC 날짜 연산을 사용한다. 다음/이전 월의 정확한 일수 차이는 고정 30일 가정하지 않는다.
- `history-export.js`: `presetDates`, `validDate`, start/end 날짜 검증, month-scoped `fetchMonth`는 기존 그대로 사용하며 선택 기간과 겹치는 월만 호출한다. `buildXml`의 record 루프 4개(서버, 기기, pending, conflict) 모두 `validDate(day) && day >= startDate && day <= endDate` 필터를 적용. 선택한 실제 일자와 preset 값은 XML `<period startDate endDate preset ...>`과 `range` 파일명에 포함된다. 범위 밖 개인기록/메모/편지/충돌이 XML에 혼입되지 않게 차단한다.
- 이번 년도/최근 1년/최근 6개월/최근 3개월 모두 원본 데이터는 조회만 하고 변경하지 않는다. 아내 회복 PIN 잠금/권한 변경 시 취소, 원격 월 조회 실패 시 자동으로 완전 XML 다운로드하지 않고 부분 XML만 명시 선택 가능, 기기 기록 보호는 기존과 같다.
- `design.css`는 `.history-export-presets/.history-export-dates` 버튼 및 시작일~종료일 반응형 UI를 추가. `index.html`의 history-export.js/design.css cache query 갱신 필요. `tests/history-export-ui.test.js`는 year-to-date, rolling-6, 직접 수정 날짜 범위/실제 XML 일자 필터링, 시작>종료 거절 테스트. `tests/history-export.test.js`는 1년/6개월/3개월·윤년, 서버/기기/pending/conflict 범위 외 불포함 테스트. GitHub Actions Pages CI가 자동 실행한다.


## 45. 2026-11-11 — 유하 수면 질·맥락 기록과 실측 각성시간 차감

- 사용자가 공유한 개선안 5개를 실제 **수면 기록** 탭에 구현: (1) 여행·질병·특별 일정/평소 체크박스, (2) 그날 밤 입면 상태 calm/fussy/crying, (3) 낮잠 시간 출처 observed/daycare/caregiver, (4) 이날 아침 기준 밤중 각성 횟수와 밤중 깨어 있던 총 분, 아침 컨디션 bright/ordinary/tired/fussy, (5) '기록 기반 생활 리듬 참고 점수'로 명칭 명시. 관찰용 항목은 수면 질을 의료적으로 진단한다고 주장하지 않는다.
- 날짜 의미: bedTime/asleepTime/onsetState는 선택 날짜의 **그날 밤**, wakeTime/nightAwakeMinutes/nightWakings/morningCondition은 선택 날짜 **그날 아침**, napStart/napEnd/nap2Start/nap2End/napSource는 선택 날짜 낮잠, specialFlags는 그날 특수 상황. 전날 밤 입면→오늘 아침 기상으로 계산하는 날 D의 밤잠에는 **D의 nightAwakeMinutes를 차감**한다. `nightDurationGross(D)`는 전날 실제 잠든 시각부터 D 기상까지 240~960분 범위, `nightDuration(D)`는 관찰된 wake 총분만 차감. 미입력은 관측된 0이 아니므로 임의로 0분이라 표시하거나 `nightWakings=0`이라 기록하지 않는다. 관찰된 awake가 gross를 넘으면 앱은 시간 입력을 거절하고(기존 비정상 기록은 total=null) Sheets H열 수식은 공란을 반환한다.
- 기존 수면 점수 자체의 감점 비율은 유지. **일상 수면 규칙성** 비교에서 여행·질병·특별 상황을 표시한 날 또는 그 전날의 취침을 제외하고 과거 7일 기준선에서도 제외. 날짜별 실제 총수면량과 AASM 연령별 권고 비교는 유지하되 별도 특수 상황 메모를 붙인다. 낮잠이 어린이집 추정/보호자 전달이면 평가의 관측 정확도 주의를 붙이며, 기록된 밤중 각성 및 아침 컨디션 등은 진단/추가 임의 감점이 아니라 관찰 지표다.
- 수면 탭 월별 리포트에 기상 중 평균 분/각성 횟수 평균(각각 실제 기록한 날만 분모), 특수 상황 일수, 낮잠 직접 관찰·어린이집 추정·보호자 전달 일수, 입면 울음과 피로/보챔 일수 등의 학술적으로 과장하지 않는 해석을 추가. XML 추출 `fieldDefinitions`에도 6개 신필드와 새로운 24시간 계산 규칙/미기록 의미를 추가.
- Google Sheets `SLEEP_LOG`의 원래 A:M과 N:O 기존 중복 제목을 보존하며, **현행 신규 관찰 6개 항목은 P:U**: P nightAwakeMinutes, Q nightWakings, R napSource, S onsetState, T specialFlags, U morningCondition. 이전 N:S 계획은 폐기했다(§46). getSleepMonth는 schemaVersion=3, metadataSupported=true; syncSleepChanges는 개별 새 필드에 대한 기존 세밀한 충돌 보호와 범위 검증을 그대로 적용한다. H열의 새 수식은 P열 각성분을 반영하되 음수이면 공란, J는 기존 합산. P:U 제목이 충돌하거나 제목 아래 기존 데이터가 있으면 덮어쓰기 없이 중단한다. 운영 H열의 기입된 기존 수식은 P열 차감 반영 여부를 별도 검증한다.
- **중요 운영 사항:** GitHub Pages만 자동 배포됨. 새 Apps Script `apps-script/Code.gs`를 현재 연결된 Apps Script 프로젝트에 복사하고 **기존 웹앱 배포 관리 → 수정 → 새 버전 배포**해야 새 데이터가 다른 기기까지 동기화된다. 이전 서버(schemaVersion<3)에 입력한 관찰 기록은 로컬 pending과 월 캐시에 보존하고, 서버와 주고받는 옛 수면시간 필드는 정상 동작시키며, 새 필드는 구버전 서버에 보내지 않는다. 구버전 서버 월 조회가 로컬의 신필드를 덮어쓰지 못하게 별도 복원한다. 미배포 상태는 화면에 기기 보관 안내를 명시한다. 배포 전 브라우저 사이트 데이터 삭제/앱 캐시 초기화는 금지.
- 테스트 `tests/sleep-context.test.js`: 600분 밤잠 − 40분 각성 + 90분 낮잠 = 650분, 미입력 vs 명시적 0, 비정상 각성, 특별 상황 시 규칙성 분리, 월별 통계, N:S 필드 검증, XML 및 참고 점수 표시. `tests/sleep-context-sync.test.js`: 구버전 서버 월 조회가 로컬 신필드 데이터를 지우지 못함, 구버전 서버로 신필드 전송하지 않다가 v3 연결 시 기존 안전한 동기화 API로 전송. GitHub CI에 등록. 실 기기 화면과 Google Apps Script 편집·재배포 이후 교차 기기 통합 검증은 별도 확인 대상.


## 46. 2026-11-11 — 수면 데이터 긴급 보존 및 신필드 열 충돌 수정

- 사용자 앱에서 과거 수면 기록이 사라져 보인 사건을 조사했다. 기존 월 조회 코드는 빈/불완전 서버 응답을 기기 월별 캐시에 통째로 대입할 위험이 있었다. 현행 index.html의 mergeSleepMonthWithoutErasing()는 날짜·필드별 비파괴 병합, 충돌 시 로컬 표시 원본 보호, 서버/기기 원본의 구분 스냅샷을 구현한다. 서버와 값이 상이할 때 자동 덮어쓰기/복구 추정은 하지 않는다.
- 브라우저 수면 화면에 서버 기록 다시 조회(읽기 전용), 기기 원본 백업(JSON), 월별 조회 실패/빈 응답/원본 차이 안내를 추가했다. 기기 원본 스냅샷은 yuha_sleep_rescue_20261111_ 접두사의 별도 키에 보관한다. 데이터 초기화, 캐시·사이트 데이터 삭제, 원본 시트에 대한 시험성 쓰기 금지.
- 운영 SLEEP_LOG의 기존 A:M, 중복 제목이 존재하는 N:O를 보존하고 신규 필드를 P:U(16~21열)로 이동했다. P 깨어 있던 분, Q 밤중 각성 횟수, R 낮잠 기록 출처, S 잠들기 전 상태, T 특별한 날, U 아침 컨디션이다. apps-script/Code.gs ensureSleepMetaColumns_는 헤더가 없더라도 아래 칸에 기존 데이터가 있으면 생성 중단. getSleepMonth는 A:U를 읽고 소스상 schemaVersion=3, metadataSupported=true를 반환한다.
- 실제 운영 원본과 2026-11-11 긴급 보존 백업을 읽기 전용 대조: 기존 수면 실입력 날짜 25일분은 유지되었고, 핵심 시각 필드(C:G, L:M)의 백업 대비 빠진 값 0건·기존 비공란 값 변경 0건이다. 운영 시트의 날짜 행은 42개로 사전 생성된 빈 행이 포함되므로 42일 모두 실입력한 것으로 해석하면 안 된다. 신규 P:U 값이 하나 이상 기록된 날짜는 8일이다. 다른 기기에서만 남은 미전송 기록의 완전 복구를 증명하는 수치는 아니다.
- 운영 시트에는 신규 P:U 헤더가 존재하지만 실행 중인 Apps Script /exec의 코드 버전은 별도 검증이 필요하다. 운영 H열 기존 수식은 P열을 아직 참조하지 않았고 P열 실제 각성분 기록은 0건이었다. 현행 Code.gs는 nightAwakeMinutes 편집 시 해당 H열 수식을 새 공식으로 갱신하도록 구현돼 있다. 기존 H열 전체를 임의 일괄 변경하지 않는다.
- 근거 커밋: 03490bb9(비파괴 병합), 5e701dae(P:U 점유 데이터 보호), 40a86c03(긴급 조사), 0ee821f4(브리지 연결 실패 안전화). 회귀 tests/sleep-data-rescue.test.js, tests/sleep-context-sync.test.js 등을 .github/workflows/pages.yml에서 등록했다.

## 47. 2026-11-11 — 수면 퀄리티 체크 UI 시간순 정리

- 수면 입력표 아래, 월별 분석 위의 관찰 카드를 '수면 퀄리티 체크'로 명명. 관찰 순서를 전날 밤~오늘 아침(밤중 각성) → 오늘 아침(기상 컨디션) → 오늘 낮잠(출처) → 오늘 밤(입면 상태) → 당일 특별한 상황(여행·질병·일정)으로 정리했다. '오늘 밤'은 그날 밤의 입면 과정이며 아침의 직전 밤과 혼동하지 않도록 날짜 설명을 제공한다.
- index.html drawSleepObservation(), design.css 시간순 타임라인 스타일 반영. tests/sleep-quality-order.test.js는 실제 렌더 문구·순서·기존 선택값 유지·배치를 검증한다. 커밋 8433bacb, 67e553df, 5c1e43db, be304aa5. 모바일 실기기 조작 QA와 마지막 Actions 배포 성공 판정은 별개다.

## 48. 2026-11-11 — XML 추출에 신규 관찰 지표의 원본·한글 해설 동시 포함

- 기존 history-export.js는 serverVersion/deviceVersion/pendingChanges/conflictVersions 내부의 모든 원본 필드를 직렬화하고, index.html은 신규 6개 관찰 항목의 fieldDefinitions을 이미 제공했다. 다만 데이터가 travel/fussy/crying 등 영문 코드여서 읽기 어렵고, 모든 출처에서 6개 항목이 온전히 출력되는지 전용 테스트가 없었다.
- history-export.js buildXml()의 수면 기록 항목에 sleepObservations를 추가했다. 여섯 항목은 nightWakings(밤중 각성 횟수), nightAwakeMinutes(밤중 각성 총 분), morningCondition(아침 컨디션), napSource(낮잠 출처), onsetState(잠드는 과정), specialFlags(여행·질병·특별 일정)이다. 각각 raw=원본 코드/숫자, recorded=기록 여부, dateBasis=적용 날짜 시점, 한글 해설 및 분·회 단위를 담는다.
- sleepObservations의 version source는 serverVersion, deviceVersion, pendingChanges, conflictServerValue, conflictDeviceValue로 구분한다. 기존 XML의 serverVersion·deviceVersion·pendingChanges·conflictVersions 원본은 삭제하거나 병합하지 않는다. 미입력은 recorded=false, 명시적인 숫자 문자열 0은 recorded=true로 구별한다. specialFlags의 다중 상황(예: travel,illness)도 '여행, 질병'으로 풀되 raw 원문을 유지한다. sleepObservations는 입력 데이터에 없는 계산 점수를 생성하지 않는다.
- 기존 시각 필드 bedTime/asleepTime/wakeTime/napStart/napEnd/nap2Start/nap2End도 원본 버전에 계속 포함된다. XML 기간 지정 필터는 기록 전체에 일관되게 적용되고, 아내 회복 XML의 기존 구조·PIN 검증은 변경하지 않았다. 파일 자체는 암호화되지 않는다.
- index.html sleepExportLocalMonth()에서 숫자 0이 비어 있는 문자열로 변환될 수 있던 String(row[key]||'')를 null 병합 처리로 변경해 0을 보존하고, history-export.js 캐시 키를 20261111-sleep-observations1로 갱신했다.
- tests/history-export.test.js에 6개 지표, 한글 해설, 서버/기기/미전송/충돌 출처, 0·미입력 구분, 원래 시각 데이터, 범위 밖 제외 검증을 추가했다. CI는 /tmp/yuha-sleep-observations.xml을 Python ElementTree로 파싱하여 다섯 출처 버전을 확인한다. 소스 커밋: 08a983ff(XML), 5f4dbefc(테스트), 19ce7f91(로컬 0 보존·캐시), 7a810d62(CI 파싱). GitHub 커밋과 CI 테스트 등록은 확인됐지만 마지막 Actions 성공 및 모바일 다운로드 실사용은 별도 확인 사항이다.

## 49. 2026-11-11 — 새 제작 세션 상태 및 다음 검증

- 최신 main을 기준으로 재개한다. 사용자가 '최신화'와 XML의 신규 수면 지표 추출을 함께 요청해 위 46~48을 정리했다. 이번 문서 및 README 갱신 외에 운영 Sheets 데이터와 배포된 Apps Script 코드는 직접 수정하지 않는다.
- 우선순위: (1) 최종 main SHA와 Actions conclusion=success 및 Pages 정적 파일 확인, (2) 실제 /exec schemaVersion=3·metadataSupported=true 읽기 확인, (3) 기기별 사이트 캐시·미전송 상태 보존·백업, (4) 두 기기에서 안전한 별도 테스트 날짜로 기록 저장·조회·교차 동기화, (5) 0분/40분과 H/J 계산, XML 신규 6필드 실제 다운로드·파싱 검증.
- GitHub Pages가 자동 배포돼도 Apps Script 새 버전 배포를 의미하지 않는다. 원본·긴급백업과 아내 회복 민감정보를 공개 저장소에 게시하지 않는다. 테스트 전 운영 데이터와 휴대폰 브라우저 저장소 삭제 금지. 검증하지 않은 항목은 완료라고 보고하지 않는다.

## 50. 2026-11-12 — 아내 회복 '하루 체감 수월도' 추가 및 단일 100점 종합 점수

### 사용자 요구·문제 정리
- 카카오톡 대화에서 아내가 평일 유하의 이른 취침, 주말 개인시간/가족 행사 등에 따라 체감한 하루의 수월함이 기존 7개 회복 항목 점수(예: 70점)와 다를 수 있다고 설명했다. 기존 '육아 감당 여력'은 본인이 감당할 수 있는 심리적 용량이고 실제 그날 육아·일·가사가 얼마나 수월했는지와는 다르다.
- 사용자 승인: 새 지표를 적용하되, **점수는 하나로 보이기**. 따라서 기존의 '오늘 상태'와 '가중 회복'을 서로 다른 총점으로 보여주던 UI를 통합하고, 별도의 '하루 만족도' 총점 등 추가 점수판은 만들지 않는다.

### 설계·파일
- **신규 8번째 입력**: `mental.js` FIELDS에 `ease` (한글 '하루 체감 수월도'), 질문 '오늘 하루 육아·일·가사 등을 실제로 얼마나 수월하게 보낼 수 있었나요?', 기존 0~10/0.5점/선택 재클릭 취소 UX를 재사용. 사용자 입력 없이 당일 수월도를 자동 계산하거나 과거 데이터를 채우지 않는다.
- **대표 점수 산식**: 기존 7개 점수 전부 완성 시 이전 평균 `oldMean` 산출. `ease`도 유효하게 입력되었다면 `mental = oldMean*0.70 + ease*0.30`, UI는 `Math.round(mental*10)`의 하나의 100점 종합점수. 미입력 ease는 명시적 0과 구별하고, 원래 7항목 결과를 **그대로 표시**한다(기존 방식 라벨). 기존 7항목 중 누락값이 있으면 총점은 미계산이다. 70:30은 제품 가중치이며 의학적으로 검증된 척도는 아니다. 구·신 방식의 혼합 기간 추세는 주의 문구를 표시한다.
- **UI**: `mental.js` `mainSummary()`의 '가중 회복' 중복 총점 제거, 단일 100점 대표 카드와 동일 점수의 7일 평균·전주 대비로 재구성. 월간 그래프도 단일 종합점수 변화로 변경. 기존 8개 개별 항목 점수는 입력/주간 히트맵에 유지하지만 독립적인 총점이 아니다. `weeklyMatrix()`의 종합 행은 9번째이며 `refreshOverview()`에서도 `FIELDS.length`로 계산. 월간 달력·주간 총점 및 접근성 점수 단위를 100점으로 통일. `mental.css` 신규 ease 행과 강조 카드 모바일 대응. `index.html`은 `mental.js?v=20261112-single-score1`, `mental.css?v=20261112-single-score1` 참조.
- **서버 스키마**: `apps-script/Code.gs` `MENTAL_SCORE_FIELDS_` 8번째 `ease` 추가, `getMentalMonth`은 **schemaVersion 7**. 기존 `MENTAL_LOG` A:C 구조(날짜, JSON, 수정일), 기존 회복 점수·메모·편지, API 인증·충돌 보호는 그대로. 새 데이터 열 마이그레이션·운영 원본 쓰기 없음. 클라이언트 `normalize()`는 기존 7항목에 ease:null을 추가해 호환한다.
- **구버전 서버 보호**: 구동 중 Apps Script가 v6이면 `mentalEaseBackendSupported=false`; ease가 기록된 전체 레코드의 전송을 차단하고 로컬 pending에 보관하며, 서버 v6 조회가 8번째 값을 누락해도 로컬 원본을 보존한다. 서버 v7 운영 배포 뒤에만 새 필드를 전송하고 서버 ACK + 독립 월별 재조회 검증을 통과해야 pending을 제거한다. 편지-only 저장은 기존 분리 경로를 유지. 실서버 코드 교체 및 **기존 웹앱 새 버전 배포는 GitHub Pages 성공만으로 자동 완료되지 않는다**.
- **XML**: 아내 회복 추출은 기존 `history-export.js`의 일반 오브젝트 직렬화를 그대로 사용하므로 기존 `scores`에 저장된 `ease`도 원문으로 출력된다. `mental.js`의 `FIELDS.map` 기반 정의에는 `score.ease`가 포함된다. 원본·미전송·충돌을 각 출처별로 유지한다.

### 확인·미완료
- `tests/mental-diagnostics.test.js`: 레거시 7개 평균 보전, 신규 8번째 필드와 단일 100점 표시, `ease=0` 유효성, 구서버 v6 기록 보호와 v7에서 재조회 확인을 추가. `tests/mental-server-conflicts.test.js`: JSON 스키마 v7, 기존 7항목 데이터의 ease:null, ease=0 재조회, 소수 단위 검증. GitHub Pages workflow에 원래부터 두 파일 자동 테스트가 등록되어 있다.
- 초기 UI·API 소스 커밋: `c5650bc7`(계산/구서버 차단), `c54df729`(하나의 점수 UI), `6870799e`(서버 v7), `cb1a14f6`(서버 테스트), `4b1f61f9`(CSS), `127c9226`(캐시 갱신), `f6385c05`(프런트 테스트), `e7f72aab`(100점 단위 일관성).
- GitHub Actions run **43169356015**에서 소스 `f6385c05bf93620d9eaade59161d305bd829958b` 빌드가 `completed/success`인 것을 확인했다. 본 문서와 이후 추가 커밋을 포함한 최신 최종 SHA 성공 여부는 별도 재조회한다.
- **미완료 운영**: 실제 Apps Script /exec가 v7인지, 두 휴대폰에 같은 신규 ease 값이 보이는지, 실제 XML 다운로드, 구·신 점수 화면의 물리 기기 검증. 실제 아내 회복 개인 기록을 임의 수정하거나 서버 데이터를 테스트값으로 덮어쓰지 않는다. 실서버 v7 배포 전에는 ease가 있는 날짜를 기기에만 보존하는 것이 정상이며, 브라우저 사이트 데이터 삭제 금지. 더 자세한 단일 점수 정책은 `WIFE_MENTAL_RECOVERY_SPEC.md` 제23항 참조.

## 51. 2026-11-14 — 유하 질병 기록 추가 (아내 회복 바로 오른쪽 탭)

### 요청·구현 범위
- 새로운 **질병 기록** 탭을 `daycare → sleep → mental → illness → outing` 순서로 배치. 초기 질병 발생 시각/증상, 병원 방문·진단·처방 지시, 약 프리셋/직접 이름·성분·함량·복용량 mL·간격 시간, 실제 복용/미복용, 예정 시각과 지연 안내, 일별 최고 실측 체온 히트맵, 보호자 확인을 통한 종료 기능을 구현.
- 신규 프런트 `illness-care.js`와 `illness-care.css`, `index.html` 탭 분기·아이콘·캐시 및 `.github/workflows/pages.yml` 정적 파일 포함. 복약 현황과 체온 히트맵을 상단에, 새 질병·병원·처방 입력은 접이식으로 구성. 질병 여러 건을 ID별 분리하여 선택 가능.
- 투약 이력은 약별 리스트이며 병원 방문 ID와 연결된다. 처방약 종류 프리셋은 종류 분류이며 **용량/시간 추천을 자동 입력하지 않는다**. 약이 필요시(PRN)면 미복용·지연 경고를 띄우지 않는다. 정기 복용은 실제 기록된 첫 복용 이후 입력된 n시간 간격으로 예정 시각을 계산하며 미복용으로 표시된 차수도 원본 이력에 보존한다. 경고는 앱 화면 활성 중에만 동작하며 백그라운드 푸시·SMS는 구현하지 않았다.
- 체온 `temperatures`는 ISO 시각·수치 ℃·측정부위·메모를 보존하고, 달력은 날짜별 **최고 실측값** 및 미측정일을 구분한다. 색상 기준은 의료진단 결과가 아닌 사용자 보기용 기준. 정상 체온이 측정되었다는 이유만으로 처방약 중단/질병 종료 자동 처리하지 않음.
- 질병 종료는 약별 '복용 종료 표시'와 두 보호자 확인 항목(증상·체온 안정화 및 처방대로 복약 종료)을 요구한다. 경과 수정·재개 기능과 JSON 기기 백업 포함. 삭제·수정 전에 스냅샷을 보존한다.

### 데이터·보안·배포 영향
- 로컬 키 `yuha_illness_records_v1`, `yuha_illness_pending_v1`, `yuha_illness_conflicts_v1`, `yuha_illness_snapshots_v1`를 기존 다른 영역과 분리. 기존 수면/회복/checklist 원본 키와 Google Sheets 기존 시트는 변경하지 않았다.
- Apps Script `Code.gs`에 **기록 분리용** `ILLNESS_LOG` (A=질병 ID, B=JSON, C=수정 revision), 명시적 충돌 해결 시에만 양쪽 원본 보관 `ILLNESS_CONFLICT_ARCHIVE`, 신규 API `getIllnessCases()` / `syncIllnessCase({episode,expectedRevision,resolution?})`, 프레임 브리지 allowlist 추가. **질병 전용 암호·추가 PIN·스크립트 속성 설정은 요구하지 않는다.** 기존 앱의 공통 Google 연결로 자동 조회/저장한다. 아내 회복 탭의 기존 PIN은 변경하지 않는다.
- 사용자 명시적 수동 충돌 해결 전에 서버 기록 자동 덮어쓰지 않으며 서버 revision 비교 후 원본 저장, 서버 재조회 검증이 완료돼야 기기 pending 삭제. 실서버가 아직 미배포이면 기기 로컬 기록만 사용하며, 이후 기존 웹앱 업데이트 시 자동으로 다시 동기화한다.
- **필수 배포:** GitHub Pages만 갱신돼도 새 Apps Script API는 동작하지 않는다. 기존 원본 Google Sheets에 연결된 Apps Script `Code.gs`에 최신 전체 코드를 교체하고, `배포 관리 → 기존 웹앱 수정 → 새 버전`으로 배포. 기존 `/exec` 유지. 프로젝트를 새로 만들지 않는다.
- 이번 변경에서 별도 질병 암호는 제거했다. 기존 Google 웹앱의 접근 허용 범위를 그대로 따르므로 **웹앱 URL을 아는 다른 사용자도 질병 기록에 접근할 수 있다**. 시트를 구분한다고 접근 권한이 제한되는 것은 아니다. 기존 Sheets·스크립트 속성을 초기화하지 않고 실제 유하 건강·처방 내역을 테스트 값으로 서버에 생성하지 않았다.

### 검증·인계
- `tests/illness-care.test.js`: 정기 투약/PRN/미복용·예정 시각, 최고 체온·미기록, 로컬 키 격리, 자동 종료 방지.
- `tests/illness-api.test.js`: 추가 비밀번호 없는 기존 웹앱 API 호출, 신규 독립 시트/기존 시트 불변, 병원·처방·투약·체온 복원, 원본 revision 충돌 및 사용자 선택 충돌 아카이빙, 처방값 검증.
- 상세 스키마·복약 경고 동작·의료 안전 안내·배포 순서는 [ILLNESS_CARE_SPEC.md](./ILLNESS_CARE_SPEC.md) 참고. GitHub CI 빌드 성공과 **실제 Apps Script 재배포·2기기 실사용** 성공은 구분해 판정한다.
- 후속 안정화: 질병 상세의 **발생 시각 수정** 지원, 긴 입력폼 접기·복약/체온 우선 배치, 기기 백업 스냅샷을 **최대 12개·약 400KB**로 제한하여 기존 육아 도구와 공유되는 저장소 소진 위험을 줄였다. 스냅샷을 본 기록보다 먼저 저장하고 저장 실패 시 서버 전송을 차단한다. 자동 테스트는 입력 폼을 통해 전체 질병 생성 → 방문 → 처방 → 복용 → 체온 → 완료의 시나리오를 추가했다.

### 후속 사용자 지시 — 접근 제한 제거
- 사용자 요구: **질병 기록을 따로 비공개 처리하지 말고 기존 앱 접근으로 전부 조회·저장**, 별도 인증/전용 키/연결 버튼 불필요. 이에 따라 `illness-care.js`는 탭 진입 시 `getIllnessCases()`로 서버를 자동 조회하고 이후 `syncIllnessCase()`로 자동 전송한다. 서버의 `illnessAuth_`와 질병 전용 스크립트 속성 요구 및 화면의 비밀번호 입력/수동 연결 UI를 제거했다.
- 서버 전용 시트 `ILLNESS_LOG`는 개인정보 비공개 설정이 아니라 **저장 구조 분리**만 담당한다. 브리지/웹앱 배포 접근 권한에 따라 조회·수정 가능하며 URL을 아는 제3자의 접근을 막는 가족 전용 인증은 없다.
- 네트워크 실패/구버전 서버에서는 원본과 pending을 기기에 보존. 앱 재진입·온라인 복귀·'서버 기록 다시 조회'로 자동 재시도. 서버 최신 Code.gs를 **기존 웹앱 새 버전**으로 별도 배포해야 다기기 동기화 가능.
- `tests/illness-care.test.js`는 비밀번호 없는 자동 GET→pending POST→revision 재조회 흐름을 확인하고, 기존 데이터 보호 및 충돌 저장 규칙은 유지한다.
 
## 52. 2026-11-14 — 질병 기록 UX 간소화·체온 빠른 입력·투약 묶음 설계

### 사용자 요구와 구현 결정
- 실제 모바일 화면에서 처방약의 종류·함량(mg)·제형·연결 병원 등 입력 칸이 너무 많고, 가장 중요한 열 히트맵과 실제 복용 중인 약 이름·용량이 뒤로 밀려 있음.
- **체온 빠른 입력:** 화면 상단 월간 히트맵 아래 숫자 입력 한 칸에서 `385` 입력 시 `38.5℃`, `390`→`39.0℃`, `38`→`38.0℃` 변환. 유효 구간(30~43℃) 및 허용 숫자 형식을 만족하지 않으면 저장하지 않음. 자동 변환 미리보기를 표시. 상세 측정 시각/부위/메모는 펼쳐 수정 가능. 복용 약의 숫자는 임의 소수점 변환하지 않음(용량 오해 방지).
- **투약 묶음:** 신규 기본 폼은 약 이름, 1회량, 단위(mL·포·정·방울)만 입력하는 줄을 추가하는 방식. 같은 복용 시각·동일한 처방 간격을 가진 약만 묶어 정기/필요시 모드와 n시간 간격을 함께 관리. 약 분류·mg 농도·제형은 기본 입력에서 제거; 병원·처방 종료일은 선택적 세부정보. 묶음의 ‘전체 복용 완료’ 버튼 1회로 약별 용량을 동시 기록하며, 당시 용량을 이벤트 내부 스냅샷으로 보존.
- **모바일 구성:** 질병명·최근 체온 간단 요약 → 열 히트맵 + 빠른 체온 기록 → 현재 복용 묶음(약명·1회량 대형 표기, 다음 복용/지연 가이드) → 약 묶음 추가/수정 → 예전 단독 약 이력·병원 방문·질병 종료/재개·새 질병·백업. 종료된 묶음은 접기. 이전 `medications[]` 활성 기록은 빠른 현황에도 보이게 하되 원본은 기존 방식으로 보존.
- **후방 호환:** `illness-care.js`와 `apps-script/Code.gs`에 `medicationGroups[]`을 추가. 값은 `{id,name,visitId,mode,intervalHours,endsAt,active,items:[{id,name,amount,unit}],events:[{id,at,status,note,scheduledFor,items:[투약 당시 스냅샷]}]}`. 기존 `medications[]`과 각 `doses[]`는 삭제·소급 변환하지 않음. `ILLNESS_LOG`의 시트 A:C 구조도 유지. 단일 약도 묶음 1개에 약 1개 형태로 저장 가능.

### 서버·검증
- 새 구조를 모르고 기록을 삭제해버릴 수 있는 구형 서버와 호환 위험이 있어 질병 서버 `getIllnessCases().schemaVersion`을 **1 → 2**로 올렸다. 클라이언트는 v2가 확인되지 않으면 **읽기/쓰기 동기화를 시작하지 않고 로컬 pending을 보존**한다. 이미 운영 중인 기존 앱 스크립트가 v1이면 반드시 최신 `Code.gs`로 기존 웹앱 새 버전을 배포해야 함. 앱 추가 비밀번호·스크립트 속성은 요구하지 않는다.
- `tests/illness-care.test.js`: 385 체온 변환, 잘못된 숫자 거절, 복수 약 등록/묶음 복용 기록, 용량 변경 후 과거 복용 기록 불변, 활성 묶음일 때 질병 종료 차단, v1 서버에는 새 데이터 전송하지 않음.
- `tests/illness-api.test.js`: 기존 단독 약을 유지한 상태에서 그룹 추가/읽기, 수정 시 과거 투약량 유지, 필수 복용 간격·용량·ID 중복 검증.
- `index.html`의 `illness-care.js`/`illness-care.css` 캐시 키를 갱신해 휴대폰에서 이전의 장문 처방 화면을 재사용하지 않도록 한다. 결과 확인은 **최종 GitHub Actions 성공·Pages 배포 확인**과 **실제 Apps Script v2 배포·부부 휴대폰 동기화 검증**을 구분해야 한다.
- 상세 스키마와 복약 안전 원칙은 `ILLNESS_CARE_SPEC.md` 최신 절 참고.

### 2026-11-14 후속: 체온 385 입력창 즉시 변환
- 사용자 실제 모바일 화면에서 `385`가 입력칸에 남고 아래에만 `38.5℃`가 안내되어 불편하다고 피드백함. `illness-care.js`의 `formatTemperatureInput()`이 3자리 정수 입력을 받는 즉시 입력란에 `38.5`(예: 385) 또는 `39.0`(예: 390)으로 바꾸도록 적용함. 입력 중 `38`은 3자리 연속 입력을 위해 그대로 두되 포커스를 벗어나면 `38.0`으로 표시함. 직접 `38.5`도 허용하고 invalid 값은 표시만 오류 안내하며 서버에 저장하지 않음.
- 체온 플레이스홀더 `385`를 `38.5`로 바꾸고, `input`/`focusout` 위임 핸들러와 사전 변환 안내를 적용. `tests/illness-care.test.js`는 실제 입력 이벤트 후 입력창 value=`38.5`, 커서 위치, 프리뷰, 2자리 blur, 비정상 값 유지·저장 거부를 검사. 새 자산 캐시 키 `illness-care.js?v=20261114-temperature-visible6` 적용. 이번 변경은 화면 입력 전용이므로 Apps Script 재배포나 서버 데이터 변경은 불필요.

## 2026-11-14 — 체온 추이 그래프 상시 펼침 · 측정 이력 바로 표시

- 사용자 요청: 과거 '체온 측정 이력'이 접힌 목록이라 하루 동안 체온이 언제, 얼마나 오르내렸는지 알기 어려웠음. 월간 히트맵 아래에 **선택 날짜의 시간순 체온 추이 그래프와 측정 이력을 항상 표시**하도록 변경함.
- `illness-care.js`: `dailyTemperatureReadings(temperatures,date)`가 날짜별 실측값을 절대 시각 기준 정렬하고 `temperatureTrend(c)`가 SVG 선·측정 점·최저/최고·첫/최근 온도를 렌더함. 측정 사이의 미관측 온도는 보간값으로 저장하지 않고, 1회 측정 시 점만/0회 시 빈 상태를 보여줌. 기존 접힌 체온 이력은 없애고 시각·체온·측정부위·메모를 최신순 상시 노출함. 히트맵은 각 날짜의 일 최고온도 컬러를 유지하면서 클릭 가능한 날짜 버튼으로 변경함.
- 날짜 선택 상태는 `temperatureDay`; 달력 날짜 클릭은 `temp-day`, 당일 복귀는 `temp-today`, 월 이동은 `month-prev/month-next`. 체온 저장 시 측정 날짜를 자동 선택하여 그래프와 이력을 즉시 갱신함. 선택은 조회·표시 전용이며 기존 측정 기록을 변경하지 않음.
- `illness-care.css`: `.ill-day-trend`, `.ill-trend-svg`, `.ill-temp-history` 등을 추가. `index.html`의 JS/CSS 캐시 버전 변경 포함.
- `tests/illness-care.test.js`에 임의 순서로 들어온 여러 측정값의 시간순 정렬, 선택 날짜 전환, 한 건·미기록 표시, 그래프 점 개수, 측정 이력 상시 열림, 새 체온 저장 시 당일 그래프 갱신을 추가. GitHub Actions SHA `298ab4e6bbd8`의 테스트/Pages 배포 성공 확인(2026-11-14 KST).
- 변경 내용은 화면 전용이므로 Apps Script의 질병 서버 스키마 v2 코드 자체를 변경하지 않음. 이전 턴의 약 묶음 JSON 동기화에 필요한 기존 웹앱 v2 재배포는 여전히 별도 필요.

## 53. 2026-11-14 — 다른 채팅에서 약봉투 사진을 JSON으로 변환해 가져오기

- 사용자 요청: 매번 약을 직접 입력하지 않도록 약봉투 사진을 다른 채팅에서 분석하여 앱용 JSON을 받고 붙여넣기. 추가로 앱 안에 예시·타 채팅용 요청문 복사 버튼, g 단위 및 소수 둘째 자리, 기존 묶음 복사.
- illness-care.js에 prescriptionChatRequest(), prescriptionExample(), parsePrescriptionJson(), prescriptionPreview(), 복사용 클릭 핸들러와 확인 후 등록 버튼 추가. 타 채팅용 요청문은 사진 속 실제 이름·1회량·단위·횟수·일수만 전사하고 불명확한 항목은 별도 표시하도록 명시. 임의 복약 시간 생성 금지. 예시 데이터는 모두 가상.
- JSON schema=yuha-prescription-import/v1, medications 요소 필수 name/doseAmount/doseUnit/timesPerDay/days, bundleTemplates 선택. 같은 횟수·처방 일수 기준 자동 그룹 생성 후 사용자가 약별량과 묶음을 확인해 저장. JSON 미리보기만으로 원본 변경하지 않음.
- 묶음 복사는 새 그룹 및 약 ID를 발급하고 기존 events를 복제하지 않는다. 일반 투약량은 소수 둘째 자리까지, 처방 원문의 0.3333g 등은 넷째 자리까지 정확히 보존한다. g, mL, 정, 포, 방울 지원.
- Apps Script getIllnessCases schemaVersion=3 및 illnessValidateEpisode_ 확장. v3 운영 웹앱 배포 전에는 로컬 큐만 보관하며 기기 간 동기화는 미확인. 사용자가 직접 기존 Apps Script Code.gs의 전체 최신본으로 교체 후 기존 웹앱의 새 버전 배포.
- 브라우저 캐시 키 illness-care.js/css?v=20261114-prescription-json-v3 반영. 테스트는 tests/illness-care.test.js, tests/illness-api.test.js. 본 세션에서 최신 Actions 결과를 확인한다.

## 54. 2026-11-14 — 복약 서머리 상시 표시 + 묶음 삭제·복원

### 사용자 요구 및 화면
- 기존 묶음 하위에 '시간 수정·미복용 기록/이력' 폼이 숨어 있어 실제 복약 기록을 알기 어려웠다는 피드백. **체온 히트맵 바로 아래에 날짜별 '복용 내역 · 시간별 서머리'를 상시 표시**하도록 변경했다.
- 서머리에는 오늘/선택일 이동, 완료·미복용·총 기록 횟수, 실제 복용/미복용을 **바로 기록하는 폼**(묶음·시각·상태·메모), 기록된 시각마다 묶음명/약명/실제 이벤트에 저장된 용량을 표시. 과거 개별 `medications[].doses[]`도 섞어 시간순으로 나타낸다. 묶음 아래의 중복 입력 폼은 제거하고, 묶음의 '묶음 전체 복용 완료' 원터치 버튼은 유지했다.
- 복용 묶음 카드에는 **'묶음 삭제'**를 추가한다. 확인 후 원본 `medicationGroups[]` 객체는 지우지 않고 `deletedAt` ISO 시각과 `active:false`를 남겨 서버·기기 전체 이력을 보존. 삭제한 묶음은 화면의 기본 묶음 목록·복약 서머리에 표시하지 않지만 **삭제한 묶음 → 복원**으로 복구 가능하다. 복원 후에도 active:false라 의사 처방 지시 없이 재복용 상태로 전환되지 않음.
- 삭제하기 전 changeCase가 기존 원본 스냅샷을 저장하고 서버 pending에 기록. 기존 투약량 스냅샷과 기타 수면·회복 데이터는 유지한다.

### 서버 / 테스트 / 배포
- `illness-care.js` normalize와 `apps-script/Code.gs`의 illnessValidateEpisode_에 `deletedAt` 필드 보존을 추가. **질병 API schemaVersion:4** 필수. 구버전 v3 서버는 tombstone을 제거할 위험이 있어 프런트는 v4가 배포되기 전까지 전체 질병 동기화를 막고 기기 원본·pending을 유지한다.
- 서버 버전 업데이트 과정에서 기존 **수면 API schemaVersion:3**과 **아내 회복 API schemaVersion:7**은 유지했음을 별도 검증했다.
- `tests/illness-care.test.js`: 상시 복약 타임라인, 과거 개별 약 기록 합산, 약별 실제 투약량 스냅샷 불변, 삭제 취소→보관→복원, 서버 pending 보존 확인. `tests/illness-api.test.js`: 삭제 메타데이터와 기록의 v4 저장/재조회 및 복원.
- `index.html` 스크립트와 CSS 캐시를 `20261114-dose-timeline-v4`로 갱신. GitHub Pages 변경만으로 Apps Script는 자동 배포되지 않으므로, 사용자가 현재 시트에 연결된 Code.gs 전체 최신본으로 기존 웹앱 **배포 관리 → 수정 → 새 버전**을 실행해야 한다.

## 55. 2026-11-14 — 질병 기록의 체온·열·복용 히스토리 XML

- 사용자 요청: 질병 기록의 체온 측정·열 그래프에 쓰인 실제 기록과 약 복용/미복용 히스토리를 XML로 추출.
- illness-care.js 헤더에 XML 기록 추출 버튼 추가. 클릭 시 기존 history-export.js의 팝업을 활용해 전체/특정 월/기간 지정·프리셋으로 다운로드하며 기존 저장 원본은 불변.
- history-export.js에 illness 카테고리 및 전용 buildIllnessXml 추가. 기존 getIllnessCases API를 서버에서 단 1회 조회하고 기기 cases/pending/conflicts를 별도 복사. 새 Apps Script 함수는 추가하지 않았다.
- XML 스키마: yuhaCareHistory category=illness, episodeDetails 및 hospitalVisits, temperatureHistory(시간·℃·부위·메모), dailyTemperatureSummary(날짜별 최고·최저·횟수·화면용 구간), medicationGroups(현재 처방 약별량, 실제 투약·미복용 이력과 당시 용량, deletedAt), legacyMedications(이전 개별 처방 실제 투약) 포함.
- 날짜 필터는 질병 발생일과 관계없이 실제 체온·투약·방문 시점. 서버·기기·동기화 대기·충돌 원본은 별도 version으로 출력하므로 중복 계산에 유의. 서버 실패 시 완전 XML 자동 추출 금지, 명시적 부분 다운로드만 허용.
- tests/history-export.test.js에 실제 소수 g·정 단위, 범위, 원본 비교와 미복용·삭제 이력 및 열 최고값 테스트 추가. tests/history-export-ui.test.js에서 서버 1회 조회와 부분 다운로드 검증. tests/illness-care.test.js에서 UI 버튼 및 로컬 원본 불변 확인. CI Python ElementTree 실제 XML 파싱 추가.
- index.html에서 illness-care.js와 history-export.js 캐시 버전을 20261114-illness-xml-v1로 갱신. 운영 Apps Script 질병 API v4가 배포되지 않았다면 기기 기록의 부분 XML만 생성할 수 있다.

## 56. 2026-11-14 — 질병 UI/UX 전면 개편 및 기존 체온·복약 이력 수정

### 사용자 피드백
- 질병 탭 안 입력·확인 카드가 지나치게 길고 각 관리 메뉴가 서로 다른 접기 방식으로 나뉘어 인지 부담이 큼. 약 복용 묶음 드롭다운이 '하루 2회 · 4일 · 1일 2회'처럼 약명 없이 보여 선택이 어려움. 처방 목록에 '묶음 전체 복용 완료' 버튼이 중복되어 있음.
- 질병 종료 시 처방 묶음은 다른 질병에서 자동 재사용하지 않고 현재 복용에서 제외되어야 하며, 기록된 체온과 약 복용 시각·실제량도 삭제만 아니라 **수정** 가능해야 함. 월간 체온 히트맵에 🏥 병원 방문 표시 필요. PC 상단 탭 마우스 휠 가로 스크롤 필요.

### 적용한 UX/코드
- `illness-care.js`: 질병 선택 → 진행 상태·현재 약명/1회량 간단 패널(처방 관리 바로 열기) → 열 히트맵·그래프 → 복용 내역·시간별 서머리 및 입력 → 병원 방문 타임라인 → **기본 접힌 '처방 목록·약 묶음 관리'** → 종료 확인 → 새 질병 → **기본 접힌 동기화/백업**. 유저가 자주 누르는 체온·복약 기록만 상시 노출하고 기존 JSON/수동 처방/복사/삭제/완료 목록 등은 관리 영역 안으로 통합함.
- 그룹 카드에서 중복 '묶음 전체 복용 완료' 버튼 제거. 복용 폼 `<select name=groupId>`의 option은 `groupMedicineLabel()`을 통해 실제 약명·1회량 우선 표시 + 1일 횟수 보조. 상세 그룹들은 기본 닫힌 `ill-manager` 안에 보관, 직접 이동 버튼 추가.
- 보호자가 **증상 회복 및 실제 복약 완료 체크를 모두 확인**한 때만 질병 종료를 실행하고 해당 병의 `medicationGroups[].active`와 `medications[].active`를 전부 false 처리. `events/doses`와 처방의 사전 정보는 보존(기존 XML 포함). 이후 질병을 다시 진행 중으로 열어도 약 복용을 자동 재개하지 않음.
- `feverHeat()`에 날짜별 🏥 병원 방문 마커(접근성 레이블/선택일 병원·시간·진단 표시). 병원 방문 내역 시각순 표시, 방문값 수정/삭제.
- `temperatureEditForm()`/전용 `edit-temp` 제출: 기존 측정값·일시·측정부위·메모 수정. `doseEditForm()`/전용 `edit-dose` 제출: 묶음 및 오래된 개별 약 복용 이벤트의 시점·상태·약별 실제량·메모를 기존 ID를 유지하며 갱신. 종료된 질병이라도 과거 사건 정정 가능; 새 약 추가는 여전히 재개를 요구. 전체 `changeCase`를 통해 로컬 저장·원본 스냅샷·서버 pending/revision 충돌 보호를 적용.
- `index.html`의 탭 영역 `renderTabs()`에 desktop wheel 가로 스크롤을 한 번 등록하고 실제 overflow인 때만 `preventDefault`. `.tabs`는 가로 한 줄 flex 스크롤, Ctrl+wheel 확대와 일반 세로 스크롤 유지.
- 변경 파일: `illness-care.js`, `illness-care.css`, `index.html`, `tests/illness-care.test.js`. 실제 Google Apps Script `Code.gs` 내용과 Sheets 시트 구조는 **변경하지 않음**. 이미 질병 v4를 배포한 사용자는 Apps Script 재배포 불필요, v4 미배포라면 기존과 같이 최신 Code.gs 새 버전 배포 필요.
- 참고: 기존 `medicationGroups[]`와 `medications[]`는 질병 에피소드에 소속되어 있어서 다른 에피소드에 새로 복사되지 않음. '질병 종료 시 자동 정리'는 실제 약/복용 이벤트를 영구 삭제한다는 뜻이 아니라, **그 질병의 활성 처방을 종료 상태로 정리**한다는 뜻.

## 57. 2026-11-15 — 질병 UI/UX 재점검: 체온·복약 빠른 입력 우선

### 변경 이유
- 현재 처방 요약이 앞에 오고 실제 입력이 히트맵·체온 그래프·측정 이력 아래에 밀리는 문제를 확인. 동일한 복용 내용이 상세 묶음과 이전 개별 약 하위에 중복 표시되어 입력/수정 위치가 혼란스러웠음.

### 적용 내용
- 질병 상태 → 바로 기록하기(체온 + 약 복용, 모바일 1열/PC 2열) → 열 히트맵·체온 그래프와 실제 측정 기록 → 복용 내역 타임라인 → 참고용 처방 한눈에 → 병원 방문 → 접힌 처방 관리 → 질병 종료 → 새 질병 → 백업 순으로 재정렬.
- quickTemperatureForm과 quickMedicineForm을 하나의 quickEntryPanel에서 렌더링해 체온·복약 입력 폼은 각각 한 번만 등장. 기존 개별 약도 복용 폼에서 선택하도록 legacy 접두어로 분기. 선택한 약들의 이름·1회량을 모두 미리 보여주며 전체 복용 완료의 의미를 명시. 기록 시각은 변경 가능하고 지금 버튼으로 현재 시각 즉시 입력.
- changeCase의 로컬 persist 성공 이후에만 바로 기록 카드 상단에 저장 완료 메시지 표시. 처방 관리 열림 상태는 같은 질병에서 재렌더링해도 유지.
- 묶음 하위 이력과 예전 개별 처방의 중복 기록 폼 제거. 실제 과거 투약 이벤트 및 체온 데이터는 변형하거나 삭제하지 않고 기존 시간별 이력과 XML에서 확인. 종료된 질병의 처방 내역 열람도 허용하지만 새 투약은 차단.
- XML 다운로드는 접힌 기록 백업·동기화로 이동. 변경 파일은 illness-care.js, illness-care.css, index.html, tests/illness-care.test.js이며 서버 Code.gs 및 질병 API v4 스키마는 변경하지 않음.
- tests/illness-care.test.js가 빠른 기록 위치, 중복 폼 부재, 개별약 기록, 전체 약명 미리보기, 이전 묶음 관리 펼침 유지, 저장 성공 문구, 지금 버튼과 종료 이력 열람을 검증하도록 확장됨.

## 58. 2026-11-15 — 사용자 지시대로 질병 탭 1~8 순서 재배치

### 결정된 화면 IA
- 공통 선택/상태 아래 **1 체온 히트맵, 2 체온 입력, 3 약 복용 히스토리, 4 약 복용 입력, 5 처방 JSON 및 수동 입력(같은 카드에서 모두 표시), 6 등록한 약 리스트, 7 질병 관리(새 질병 등록·완치 처리·완치 해제), 8 나머지(병원 방문·백업/동기화·원본 충돌)** 순.
- 이전에 모델이 제안했던 '바로 기록하기' 통합 입력을 강제로 상단에 배치하지 않고, 사용자 지정 영역 간 인접 관계를 정확히 지킨다. 불필요하게 현재 처방 요약을 별도 카드로 렌더하지 않는다.

### 코드
- illness-care.js의 render()를 위 순서로 재배치. feverHeat는 히트맵·실측 추이, quickTemperatureForm은 2번 별도 카드. medicationTimeline은 실제 타임라인, quickMedicineForm은 4번 별도 카드로 각각 유일한 입력창.
- prescriptionJsonForm의 접힌 JSON textarea/details를 제거해 항상 보이도록 변경. medicationGroupForm의 자체 카드·details도 제거해 동일한 prescriptionEntryPanel 카드에 수동 등록 입력까지 함께 표시. 기존 파싱·미리보기·검토 후 저장, 복용 단위·정밀도·묶음 복사, ID 및 이력 보존 규칙 유지.
- groupPanel 중복 카드 제거, registeredMedicinePanel에서 등록된 그룹·이전 개별 처방을 카드로 일원화. 약 이름·실제 1회량이 목록 제목에 표시됨.
- 질병 신규 등록·명칭/발생 시점 수정·완치/질병 종료·완치 해제를 diseaseManagementPanel 한 곳으로 이동. 완치 해제 시 종료된 처방은 자동으로 복용 중으로 되돌리지 않음. 병원 진료와 XML 등 추가 기능은 이후 섹션.
- index.html의 illness-care.js 및 CSS 캐시를 20261115-user-ordered-v8로 갱신. 새 Apps Script 배포는 이번 UI 변경 때문에 필요하지 않으며 서버 질병 schemaVersion 4 유지.
- tests/illness-care.test.js UI 회귀 검증에 위 영역 순서, JSON textarea 비접힘, 수동 그룹 폼 노출, 기존 체온·복약·진료 수정과 종료 데이터 보존, 완치 해제를 반영.

## 58. 2026-11-15 — 체온·복약 입력을 해당 그래프/이력 바로 옆으로 이동

- 사용자의 구체적 UX 지시: 체온은 히트맵·그래프 **바로 아래**에 저장 폼, 복용은 **시간별 이력 수정 바로 위**에 저장 폼을 넣는다. 병원·처방의 기존 순서는 유지한다. 약 묶음 등록은 JSON+수동 입력을 한 블록에 함께 배치하며 JSON 붙여넣기 영역은 기본 노출한다.
- illness-care.js에서 별도 최상위 체온/약 복용 입력 카드를 없애고, temperatureTrend(c,feedback)의 stats+chart 뒤/체온 기록 목록 앞에 quickTemperatureForm(c)를 렌더한다. medicationTimeline(c,feedback)의 날짜/통계 뒤/복용 이력 앞에 quickMedicineForm(c)를 렌더한다. 입력 폼 개수는 각 1개, 실제 events/temperatures 데이터 구조와 수정 액션은 유지. 저장 피드백은 기록 종류에 맞는 영역으로 전달한다.
- prescriptionEntryPanel은 하나의 ill-prescription-entry 카드 안에서 JSON textarea·복사 버튼·분석 버튼과 직접 묶음 등록 폼을 모두 펼쳐 제공. 데스크톱 두 열, 모바일 한 열이며 hidden details로 JSON을 감추지 않는다. 병원 visitForm과 등록한 약 리스트/질병 관리의 순서는 변경하지 않았다.
- CSS와 index.html의 JS/CSS 캐시를 갱신. tests/illness-care.test.js는 그래프→체온 입력→이력 및 통계→복용 입력→이력의 실제 DOM 순서, JSON·수동 동시 노출 및 병원 배치 보존을 검증한다. 서버 API v4·Google Sheets 구조·백업 XML은 변경하지 않음.


## 59. 2026-11-15 — 아내 회복 XML 추출 버튼 위치를 수면·질병 탭과 통일

- **요청·원인:** 수면 기록 및 질병 기록에서는 'XML 기록 추출' 버튼이 제목 오른쪽의 `panel-head`에 있지만, 아내 회복은 종합점수 아래 `mental-actions-row`에 있어 탭별 위치가 달랐다.
- **화면 변경:** `mental.js`의 `view()` 헤더 오른쪽에 기존 `id="mentalHistoryExport"` 버튼을 단 한 번 렌더하고 공통 `history-export-trigger` 클래스를 적용. 요약 아래 작업줄의 중복 버튼만 제거하고 '오늘 기록' 및 '기기 원본 백업'은 유지. 다른 탭의 상단 버튼 구조는 변경하지 않음.
- **기능·보호:** 기존 `bind()`의 클릭 처리와 `openMentalHistoryExport()`는 그대로 사용한다. 회복 화면이 PIN으로 잠겨 있을 때는 버튼을 노출하지 않고, 해제된 경우에만 다운로드 팝업에 접근한다. 데이터 로딩/병합, XML 기간 선택·내용·파일명·미동기화 보호는 미변경.
- **배포·캐시:** `index.html`의 `mental.js` 버전을 `20261115-mental-xml-header-v2`로 갱신. `tests/history-export-ui.test.js`에 헤더 내 버튼 1개, 기존 클릭 이벤트 유지, 캐시 키 회귀 검사를 추가. `main` 직접 커밋 후 Pages 자동 배포 대상.
- **데이터/API:** 프런트엔드 위치 수정뿐이다. Google Apps Script `Code.gs`, Google Sheets 스키마·실기록, PIN, 로컬 저장소·pending, 기타 탭 데이터는 수정하지 않았다. 이번 작업을 위한 Apps Script 재배포는 불필요하다.
- **검증 구분:** 코드 문자열 기반 구조/이벤트/캐시 회귀 테스트는 CI에 포함. 실 삼성 모바일의 시각적 정렬과 다운로드 동작은 운영 기기에서 별도 확인 대상이며, 이를 완료로 간주하지 않는다. 최종 GitHub Actions Pages 실행 성공 여부는 실제 run의 결론을 기준으로 판정한다.


## 60. 2026-11-15 — 전체 탭에서 공통 성격 UI의 위치 통일

- **요청 및 범위:** 아내 회복 탭의 XML 추출 버튼뿐 아니라 모든 탭의 제목, 설명, 기록 추출, 백업/서버 재조회, 날짜 이동 UI 위치를 대조해 동일 역할은 동일한 슬롯에 배치한다. 얼집·외출·매일 청소·주말 청소·수면 기록·아내 회복(잠금·해제)·질병 기록·설정 총 8개 탭 검토.
- **상단 제목:** 모든 탭 렌더에 `panel-head tab-panel-head`, `tab-panel-heading`, `panel-title`, `count`를 재사용. 기존 질병 탭만 별도 `h2/p` 스타일이어서 공통 제목/보조 설명으로 변경. 회복 PIN 잠금 화면에도 상단 제목만 공통 위치에 노출하며, 민감한 XML·백업 버튼은 계속 잠금 해제 뒤에만 표시.
- **XML 추출:** 수면·회복·질병 모두 제목 오른쪽의 `history-export-trigger`. 회복은 기존 위치 이전 작업(§59) 유지. XML 데이터 생성기, 항목·기한·기기/서버 버전 표기 및 PIN 권한 규칙은 수정하지 않음.
- **원본 보호 도구:** 수면·회복·질병 탭의 기기 원본 백업을 모두 제목 바로 아래 `tab-utility-bar`로 이동. 수면·질병 서버 재조회도 해당 줄로 이동하여 중복 제거. 아내 회복은 원래 PIN 로그인 시 자동 동기화하므로 임의 서버 갱신 동작 추가 없음. 수면 상단 '기존 기록 보호·조회 상태' 카드와 질병 하단 접힘식 기록 저장·동기화 상태 설명, 회복의 개인정보 설명은 유지.
- **상태 안내 위치:** 백업/재조회 도구 바로 아래를 기록 보호·동기화 상태 안내 자리로 통일했다. 수면의 상시 기록 보호/조회 카드, 회복의 접힌 개인정보·자동 동기화 패널, 질병의 접힌 기록 저장·동기화 상태를 이 위치에 둔다. 회복 입력/편지/진단 정보와 질병 원본 충돌 해결 UI는 기존 기능을 보존하며 필요한 경우 아래에서 확인한다.
- **기간 선택:** 수면 월간·주간 입력표 및 회복 월간·주간 히트맵 및 회복 월간 히트맵은 기존 `이전/오늘/다음`을 `tab-period-head` 패턴으로 통일. 질병 월간 체온 히트맵은 카드 헤더 왼쪽에 제목, 우측에 월과 이전/오늘/다음 버튼을 배치. 질병 복약 날짜 이동도 왼쪽에 날짜, 오른쪽에 이전/오늘/다음. 질병의 오늘 버튼은 기존 `temp-today`·`dose-day-today` 이벤트를 재사용하며 새 날짜/기록 저장 로직은 추가하지 않는다.
- **기능 보존:** 체크리스트 4개 탭 하단 체크 해제 버튼, 설정 관리 동작, 수면 시간표·회복 입력/편지·질병 체온과 복약·처방의 기존 순서 유지. 기기·서버 원본, pending, PIN, Google Sheets와 `apps-script/Code.gs`, API 주소 변경 없음. Apps Script 재배포 불필요.
- **수정 파일:** `index.html`, `design.css`, `mental.js`, `mental.css`, `illness-care.js`, `illness-care.css`, `tests/history-export-ui.test.js`, 본 MD. CSS/JS 캐시는 최종 `20261115-common-tabs-v2`로 갱신.
- **QA 및 배포:** 동적 화면의 공통 클래스/위치, 각 버튼 단일 인스턴스, 원래 이벤트 연결, XML 잠금 노출, 날짜 이동 제어를 `tests/history-export-ui.test.js`로 회귀 검사. GitHub `main` 자동 배포는 후속 최종 커밋의 Actions 결과를 기준으로 별도 확인. 실제 사용자 휴대폰 시각·동작 검증과 운영 Apps Script 상태를 GitHub CI와 혼동하지 않는다.


## 61. 2026-11-15 — 기기·브라우저별 마지막으로 열었던 탭 복원

- **사용자 불편:** 앱을 새로 열 때마다 `daycare`(유하 체크리스트)부터 표시되어 매번 수면·회복·질병 등의 마지막 사용 탭을 다시 선택해야 함. 사용자 의도는 각 기기에서 **마지막으로 실제 열어 둔 탭을 다시 열기**이며 Google Sheets를 통한 모든 기기의 탭 선택 동기화가 아님.
- **원인:** `index.html`의 `currentTab = "daycare"` 하드코딩 및 캐시 스냅샷의 `daycare`만 먼저 그리는 초기 렌더. 앱 재실행·새로고침 시 마지막 탭을 읽거나 저장하는 코드는 없었음.
- **설계·구현:** `index.html`의 독립 기기 로컬 키 `yuha_care_last_tab_device_v1`에 유효한 탭 키 한 개만 `localStorage`로 기록. 지원 값 `daycare,sleep,mental,illness,outing,daily,weekly,settings`만 허용. `readLastVisitedTab()`이 최초 로드에서 저장값을 읽고, 없거나 알 수 없는 탭이면 `daycare`로 복귀. `rememberLastVisitedTab()`은 유효한 탭으로 **사용자가 실제 이동했을 때만** 쓰며, 렌더·서버 응답·체크리스트 저장 과정에서는 덮어쓰지 않음. 저장 공간 거부/예외 시에도 탭 탐색은 유지.
- **탭 전환 일원화:** 공통 `activateTab()`이 탭 클릭과 설정 탭의 '탭 보기' 이동을 모두 처리해 로컬 선호를 기록. 기존 회복→다른 탭 이동 시 `YuhaMental.lock()`, 질병→다른 탭 이동 시 `YuhaIllness.stop()` 생명주기 유지. 기존 수면·회복·질병 데이터/서버 API 불변.
- **첫 화면의 잘못된 미리보기 방지:** Apps Script 연결 이전 실행되는 기기 캐시 프리뷰도 같은 마지막 탭 로컬 키를 먼저 읽도록 수정. 우측에 있는 탭을 복원할 때 상단 가로 탭 메뉴도 최초 렌더링에서 해당 선택 탭이 보이도록 1회 스크롤 정렬. 체크리스트 4개 탭은 선택 탭의 저장 캐시를 즉시 보여주고, 수면·아내 회복·질병·설정은 유하 체크리스트가 잠깐 나타나는 현상을 막기 위해 해당 탭 제목+로딩 안내만 보여준 뒤 기존 실제 `render()` 경로에서 로컬 기록·PIN 화면을 그린다. 체크리스트 캐시가 없더라도 저장된 탭에 맞는 초기 로딩 제목을 노출. 회복 기록은 PIN 잠금을 해제하지 않으며 초기 프리뷰에 민감 기록을 직접 삽입하지 않음.
- **기기별 분리:** 키는 브라우저의 동일 출처 localStorage에만 있고 `CLIENT_CACHE_KEY`, Google Sheets `CHECKLIST_DB`, Apps Script 데이터, 서버 동기화 값으로 전송하거나 합치지 않는다. 동일 기기에서도 브라우저 프로필 또는 앱 데이터 저장 공간이 다르면 별개이며, 사이트 데이터 삭제/시크릿 세션에서는 첫 탭으로 복귀할 수 있음.
- **변경 파일:** `index.html`, `README.md`, `tests/last-visited-tab.test.js`, `.github/workflows/pages.yml`, 본 MD. 새 회귀 테스트는 기기 2개 분리, 새로고침 복원, 최초/잘못된 탭·스토리지 실패 폴백, PIN 잠금 및 질병 타이머 정리, 설정 '탭 보기', 체크리스트/회복 등 캐시 프리뷰와 잘못된 탭 플래시 방지를 검증한다.
- **배포/검증 경계:** 기존 GitHub Pages `main` 자동 배포 대상의 프런트엔드 변경. 이 기능으로 Apps Script 웹앱 새 버전 배포, DB 컬럼 변경, 과거 기록 복구 작업은 필요하지 않다. JS/DOM 합성 회귀 테스트 및 CI 실행, 실제 GitHub Actions `conclusion=success`, 삼성 모바일의 실제 열람은 서로 별도 판정하고, 확인하지 않은 단계는 성공이라고 기록하지 않는다.


## 62. 2026-11-15 — 마지막 탭 기능의 실제 배포 실패 원인 수정

- **재현:** 사용자 기기에서 마지막 탭 복원이 적용되지 않고 항상 첫 체크리스트 화면으로 진입. 최신 `main` 커밋 `5ab712ae91fdcf9f6dc988e80ba481213b69f5fa`의 실제 GitHub Actions push run `43669134303`은 `conclusion=failure`이며 Pages 배포 단계까지 도달하지 못함. 단순 GitHub 코드 반영을 배포 성공으로 간주하면 안 된다는 사례.
- **실패 원인 확인:** `Verify artwork paths and integrity before publishing` 단계의 `node tests/illness-care.test.js`가 `TypeError: tabs.querySelector is not a function`으로 실패. §61에서 추가한 `renderTabs()` 초기 선택 탭 가시성 정렬이 실제 브라우저 DOM의 `querySelector`를 사용하는 것은 정상이나, 기존 데스크톱 휠 회귀 테스트의 `tabs` 모의 객체에 해당 메서드가 누락되어 있었음. 실제 화면 오류가 아니라 **테스트 모의 DOM 불일치 → CI 배포 중단**이 직접 원인.
- **최소 수정:** `tests/illness-care.test.js`의 `testPcWheelNavigationHasOverflowGuard`에서 모의 tabs에 `querySelector('.tab-btn.active')`를 제공하고 해당 테스트는 `tabOrder: []`이므로 null 반환. 운영 `index.html`의 탭 기억·렌더·PIN·기록 로직 및 Apps Script/Google Sheets는 변경하지 않음.
- **검증 원칙:** 해당 테스트 수정의 최종 `main` 푸시 run에서 전체 CI 테스트와 GitHub Pages 배포, 사후 smoke test의 `conclusion=success`를 확인해야 실제 서비스 반영을 판정할 수 있다. 이후 동일 기기/브라우저에서 다른 탭을 선택→닫기→같은 주소로 다시 열어 복원 확인. 이 절 추가 시점에 실제 모바일 사용자 QA는 미완료.
- **추가 확인한 실패:** 첫 테스트 모의 DOM 수정 후 run `43671521477`의 `tests/illness-care.test.js`에서 과거 버튼 문구 `서버 재조회`와 현재 UI 문구 `서버 기록 다시 조회`가 불일치하여 실패. 테스트를 실제 공통 작업줄의 `data-act="refresh"` 및 문구에 맞춰 수정. 이후 run `43671586748`에서 **모든 코드/회귀 테스트 통과 및 `github-pages` 아티팩트 업로드 성공**, 다만 `actions/deploy-pages@v4`가 업로드 직후 메타데이터 조회에서 0건을 반환하여 배포 실패. 같은 실행의 GitHub API 아티팩트 목록에는 `github-pages` ID `14143989639`가 정상 존재함을 확인하여 아티팩트 인덱싱 시차로 진단.
- **배포 경합 보강:** `.github/workflows/pages.yml`에서 `actions: read` 권한을 명시하고, 업로드 다음에 해당 실행의 GitHub Actions artifact 목록을 CLI로 조회하여 `github-pages`가 보일 때까지 제한 횟수 재확인한 후 배포하도록 변경. 실제 배포 및 smoke test 결과는 해당 후속 run으로 판정.
- **실제 첫 배포 성공:** GitHub Actions push run `43671896217`, 커밋 `2e4f3f6c427bef609d73052a0d00ed91084e52d6`의 `conclusion=success` 확인. 테스트·아티팩트 등록 확인·Pages 실제 배포·공개 정적 파일 스모크 테스트 모두 성공. 중복 큐에 막히는 이전 전역 concurrency group을 branch별 `pages-${{ github.ref }}`로 분리한 후 정상 실행됨. 후속으로 공개 `index.html`에 마지막 탭 코드가 실제 올라왔는지 확인하는 smoke test를 추가함. 실제 삼성 브라우저의 마지막 탭 복원 실측은 아직 사용자 확인 대상.

## 63. 2026-11-18 — 부부 기기 간 데이터 불일치 전 탭 동기화 재점검

### 재현·실제 서버 확인
- 두 기기에서 서로 다른 유하 질병 기록이 표시되는 문제 제기 후 **질병뿐 아니라 8개 탭 전체**를 재검토했다.
- 실제 운영 Google Sheets '유하 육아 도구 모음'의 `ILLNESS_LOG` A1:C30을 읽기 전용 확인: 1개의 '발열' 질병 레코드, 체온 16건, 약 복용 묶음 이벤트 15건, 방문 1건이 존재. 이것은 서버 원본의 존재를 뜻할 뿐, 개별 휴대폰의 실제 동기화 상태까지 입증하지 않음. `CHECKLIST_DB`에도 체크리스트 4개 탭의 기존 데이터가 존재했다. **운영 스프레드시트 셀 데이터는 수정·초기화하지 않았다.**
- 문제의 공통 원인: 로컬 우선 표시 자체는 안전하지만, 이전에 서버와 동기화된 **낡은 기기 사본이 최신 서버 기록보다 우선 표시**되거나, 쓰기 ACK/조회 성공 문구를 실제 서버 반영으로 오해할 여지가 있었음. 체크리스트 기존 `saveAppData`는 전달된 `updatedAt`을 검사하지 않는 무조건 덮어쓰기였고, 구 `getAppData`는 JSON 파손 시 기본값으로 서버를 재설정할 수 있었다.

### 8개 탭별 변경
1. **얼집·외출·매일 청소·주말 청소:** 동일 `CHECKLIST_DB`의 전체 JSON을 공유하므로 4개 탭은 하나의 원자적 revision CAS(Compare-And-Swap)로 보호한다. `apps-script/Code.gs`의 `saveAppData`가 `LockService` 하에서 기존 revision과 요청 `updatedAt` 일치 검증 → 저장 → 고유 revision 발급. 불일치 시 **`ok:false,conflict:true`** 반환해 구버전 클라이언트도 저장 실패로 인식; 절대로 서버를 덮지 않는다. `getAppData(forceFresh)`의 `schemaVersion:2` 및 신뢰성 있는 강제 조회를 도입. 기존 체크리스트 행의 JSON이 비었거나 파싱 실패하면 **기본값으로 재설정하는 위험한 코드를 제거하고 원본 그대로 유지한 채 오류 반환**.
2. **체크리스트 클라이언트:** 서버 schemaVersion 2 전에는 변경을 기기 캐시 `dirty`에만 보관, 구 API로 위험한 저장은 하지 않는다. 충돌 원본은 `yuha_checklist_conflict_snapshots_v1`로 양쪽을 저장하고 사용자 선택 이후에만 다음 CAS 저장. 원본 백업 실패 시에도 결정/덮어쓰기 차단. ACK만으로 dirty를 해제하지 않고 **서버 `getAppData(true)` 재조회에서 revision과 실제 전송 JSON을 모두 확인**한 뒤 완료. 저장 도중 새 편집이 생기면 미전송 상태 유지. 앱 복귀/다른 체크리스트 탭 복귀 시 최근 서버 수정 재조회.
3. **수면:** `SLEEP_LOG` 날짜·칸별 CAS 저장 유지. 기존 verified `sleepServerMonths` 스냅샷과 현재 기기 캐시가 정확히 일치하고 해당 필드에 pending이 **없을 때만** 다른 기기의 더 최신 필드(명시적으로 비워진 값 포함)를 반영. 불명확한 기기 데이터와 전송 대기는 별도 원본·불일치 안내를 유지. 120건 이하 배치. `syncSleepChanges` 후 touched month(s)와 프로필의 서버 `getSleepMonth` 재조회가 전송값과 일치할 때만 pending 제거. 충돌 해결 적용에도 동일. 포그라운드·탭 복귀 시 강제 서버 갱신.
4. **아내 회복:** 기존 `MENTAL_LOG` PIN/필드별 충돌 비교/원본 보호, 저장 후 원격 재조회 검증을 유지. 새 `yuha_mental_last_verified_server_v1`을 통해 **마지막으로 확인한 클라우드 원본과 정확히 동일한, 미편집 기기 기록**인지 증명할 수 있을 때만 최신 기기 간 값을 원본 아카이브에 보존한 후 반영. 근거 없는 '로컬 기록이 더 풍부함' 덮어쓰기 금지. 앱 복귀/포커스 시 15초 제한 재조회, 상단에 `서버 기록 다시 조회` 버튼 신설. PIN 잠금 유지, 키 원본을 GitHub에 저장하지 않음.
5. **유하 질병:** `ILLNESS_LOG` 서버만 보유한 질병을 신규 기기에 가져오면 선택된 에피소드가 없어 '기록 없음'으로 표시되던 문제 방지. 정상 서버 revision이 붙은 오래된 기기 원본 또는 검증된 별도 클라우드 baseline과 일치하는 기기 원본은 스냅샷 보관 후 최신 서버로 갱신. 로컬 pending/서버 충돌은 계속 보존하며 화면 상단에 서버 확인 전/미확정/충돌 경고 노출. 서버 저장 후 재조회가 성공하면 verified baseline도 업데이트. 앱 복귀/포커스에서 재조회(중복 호출 15초 제한).
6. **설정:** 공유 생년월일은 `APP_SETTINGS`의 값(수면 API 조회/저장)을 따르며 설정 화면에서 미저장·서버 확인 여부를 노출. 새로 열거나 앱으로 돌아오면 서버를 갱신한다. 기기별 마지막 열람 탭만 **의도적 로컬 환경설정**이고 절대 Google Sheets에 통합하지 않는다.
7. **전체 상태 분리:** '기기에 저장됨', '서버 전송 대기', '서버 조회 완료', '서버 저장 및 재조회 검증 완료', '원본 충돌'을 섞어 표시하지 않는다. 실제 서버 접속 없이 표시한 기기 기록은 다른 기기의 값과 같다고 주장하지 않는다.

### 변경 파일·검증·운영 제한
- 변경 파일: `apps-script/Code.gs`, `index.html`, `illness-care.js`, `mental.js`, `tests/shared-cross-device.test.js`, `tests/last-visited-tab.test.js`, `.github/workflows/pages.yml`, `README.md`, 본 MD. `index.html`의 `illness-care.js` 버전은 `20261118-shared-illness-v2`, `mental.js` 버전은 `20261118-shared-mental-v1`로 갱신. 다른 서버 데이터는 변경 금지.
- 새 CI는 (a) 체크리스트 서버 CAS에서 낡은/무버전 기기 쓰기 거부, (b) 수면 clean baseline 갱신·pending/미확인 데이터 보호, (c) 질병 신규/낡은/미전송 기기 데이터 분리, (d) 포그라운드 재조회와 UI 상태코드, (e) 기존 질병/수면/회복 보호 테스트를 실행한다. 테스트는 실제 사용자 휴대폰 QA와 구분한다.
- **필수 운영 단계 미완료:** GitHub Pages에 프런트 코드가 배포되어도 **Google Apps Script 기존 `/exec`의 `Code.gs` 운영 버전은 자동 변경되지 않는다.** 연결된 스프레드시트의 Apps Script 편집기에서 저장소 최신 `apps-script/Code.gs` 전체를 적용하고 **배포 관리 → 기존 웹 앱 배포 수정 → 버전: 새 버전 → 배포**가 필요하다. 이 동작을 수행하지 않았다면 현재 체크리스트 수정이 클라우드에서 차단되어 **기기에만 저장**되도록 의도적으로 보호했다. PIN/URL 및 스프레드시트 실제 데이터 수정 없음.
- 운영 배포 검증은 **최종 메인 커밋에 대응하는 `Deploy YUHA CARE` push run의 conclusion=success와 `Smoke test published envelope artwork`**를 근거로 보고해야 한다. 수면·질병·회복 API의 실제 Apps Script 운영 버전 및 사용자 양쪽 모바일의 실측 동기화는 별도 단계이며, 확인하지 않았다면 '완료'로 보고하지 않는다.
- **2026-11-18 최종 프런트 실제 배포 검증:** 자동 테스트/아티팩트 업로드/Pages 배포/공개 정적 리소스 확인 모두 GitHub Actions run `44211054234` (`6a5c3d7ef3aedb97830fa231a7005b612faa1a39`)의 `conclusion=success` 확인. `tests/shared-cross-device.test.js`의 체크리스트 서버 CAS, 수면 서버 최신화 및 로컬 보호, 질병 두 기기 분리와 신규 기기 서버 기록 표시, 모든 탭 복귀 재조회 검증 PASS. 문서 최신화 직전 이 커밋에서 프런트가 성공 배포됐으며 본 문서 추가 커밋의 최종 Actions는 별도 확인한다. **Google Apps Script 현재 운영 `/exec`에 v2 저장 API가 실제 배포되었다는 뜻이 아니며, 사용자 기기 두 대 실제 QA도 수행하지 않았다.**


## 64. 2026-11-18 — 약봉투 사진 JSON에 '약 용도·효능 분류' 원문 추가

- **사용자 요청:** 약봉투/복약안내를 별도 채팅에 붙여 JSON으로 변환한 뒤 YUHA-CARE 질병 기록에 등록할 때, 약의 용도 설명(예: '[진해거담제, 기침감기약]')도 함께 보관하고 싶음. 사용자 사진에는 여러 제품명 오른쪽에 대괄호로 마크로라이드계 항생제, 페니실린계 항생제, 진해거담제·기침감기약, 항히스타민제·알레르기 치료제, 비염·콧물약, 정장제, 소염진통제 등 분류가 기재됨. **실제 약명·용량·환자정보는 공개 저장소에 올리지 않음.**
- **기존 불편 원인:** `prescriptionChatRequest()`가 이름·용량·횟수·일수만 요구하고 `parsePrescriptionJson()`는 그 외 필드를 버렸음. `normalize()`도 `medicationGroups[].items[]`의 다른 필드를 버리고, Apps Script `illnessValidateEpisode_()`도 같은 화이트리스트 방식이라 서버 왕복 시 용도 문자열이 삭제될 수 있었음.
- **하위 호환 형식:** 기존 `yuha-prescription-import/v1` **그대로 유지**. `medications[]` 각 항목에 **선택 필드** `purpose`(복약안내 인쇄된 용도·효능 분류의 정확한 원문, 최대 160자)를 허용. 없는 필드는 빈 문자열로 정규화하므로 기존 JSON과 기존 질병 기록 정상 동작. 사진에 용도가 없거나 불명확하면 **임의 지식·효능 추정 금지**, 필수 복약정보가 읽히는 약은 넣되 `purpose` 생략. 여러 분류는 원문 순서와 구분자 그대로 보존. 사진의 숫자 자릿수 및 시간 간격 미추정 규칙 변경 없음.
- **프런트엔드:** `illness-care.js`의 `prescriptionExample()` 가상 샘플에 약별 `purpose` 추가, `prescriptionChatRequest()`에 정확한 인쇄 내용 추출 지침 추가. `parsePrescriptionJson()`가 문자열 여부/길이를 검증한 뒤 약 묶음 items에 보존. JSON 분석 미리보기, 현재 처방 한눈에, 등록 약 목록(복약안내 용도 배지), 수동 약 등록·수정, 묶음 복사 및 개별 복용 당시 스냅샷에도 전달. UI는 HTML 이스케이프 적용, CSS는 모바일 1행 전체 너비의 선택형 용도 입력란과 작은 설명형 텍스트. 기존 `CATEGORIES`는 약명으로 자동 부여하지 않음.
- **중복 가져오기:** `samePrescriptionGroup()`은 기존과 같이 이름·수량·횟수·일수를 기준으로 중복 여부 판정하며 용도 차이로 새 묶음 중복 생성하지 않음. 재가져온 같은 약에 `purpose`가 새로 확인되면 **기존 purpose가 빈 경우에만** 사용자 확인 후 보충. 이미 입력된 설명이 다르더라도 자동으로 덮지 않음. 기존 투약 이벤트, 약명·용량·간격은 변경하지 않음. 앱 기기 저장/서버 대기 큐 및 스냅샷 경로를 그대로 사용.
- **서버:** `apps-script/Code.gs` `illnessValidateEpisode_()`의 legacy `medications[].purpose`, `medicationGroups[].items[].purpose`, `events[].items[].purpose` 화이트리스트에 포함(160자). `ILLNESS_LOG` 동일 A:C JSON 저장, `getIllnessCases` `schemaVersion:4` 유지(선택 필드로 하위호환). 신·구 원본은 그대로 읽고, 서버가 새 목적 필드를 반환한 경우에만 클라이언트 저장 후 readback이 성공하도록 기존 무손실 검증 유지. **Google Apps Script 새 버전 배포가 필수**이며 GitHub Pages 배포만으로는 서버가 바뀌지 않음.
- **XML:** `history-export.js` 질병 원본 XML의 처방약 `drug purpose="..."`, 과거 실제 복용 스냅샷 `drug purpose="..."`, legacy `medication purpose="..."` 속성 및 fieldDefinitions에 포함. `&` 등은 XML 이스케이프. 과거 스냅샷을 새로운 현재 용도로 소급 수정하지 않음.
- **변경 파일:** `illness-care.js`, `illness-care.css`, `history-export.js`, `apps-script/Code.gs`, `index.html`, `tests/illness-care.test.js`, `tests/illness-api.test.js`, `tests/history-export.test.js`, `tests/history-export-ui.test.js`, `README.md`, 본 MD.
- **웹 캐시 키:** `illness-care.js?v=20261118-purpose-v1`, `illness-care.css?v=20261118-purpose-v1`, `history-export.js?v=20261118-purpose-v1`. 수면/아내 회복/체크리스트의 데이터와 실제 운영 스프레드시트 값은 이번 변경에서 수정하지 않았다.
- **CI 검증:** 기존 전체 Pages CI + 질병 JSON의 optional purpose, 구형 JSON 호환, 수정·복사·기존 묶음 정보 보충, 브라우저 HTML escaping, Apps Script 서버 저장·읽기·복용 시점 스냅샷, XML 출력의 `&amp;`를 검증한다. 운영 Apps Script의 실제 배포 상태, 실제 두 기기 표시 여부는 별도 확인하며 검증되지 않은 경우 성공으로 단정하지 않는다.
