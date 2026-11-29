# Apt 검색 운영 점검

검색 결과는 단지별 신고 거래가와 브랜드·역세권·대단지·신축·평지·초등학교 점수로 표시한다. 점수를 산정할 근거가 없는 항목은 미확인으로 표시한다. 같은 단지에서 여러 면적대가 검색되면 면적대별로 한 줄씩 표시한다.

## 검색 오류 확인

1. `GET /api/apt/search`의 `source`가 `APT_FIRESTORE`인지 확인하고 `revision`, `months`, `confirmedDistrictMonths`를 기록한다.
2. 503이면 Cloud Run의 Firestore 접근과 `apt-data`의 `apt_search_v1/active`를 확인한다.
3. 국토교통부 갱신 실패는 Cloud Run의 `[apt] official trade refresh failed` 로그를 확인한다. 수집 완료 달은 수집본을 읽고, 다른 달은 보유한 공개 파일 자료를 표시한다.
4. 기존 실거래 이력 URL은 Apt DB에서 저장된 자료의 범위를 표시한다. 기존 예산 추천과 단지 목록 API는 410에서 새 검색 API 경로를 안내한다.

## 배포 확인

`main`에 변경이 반영되면 [GitHub Actions](../.github/workflows/deploy.yml)가 빌드와 테스트를 실행하고 Cloud Run 후보 리비전을 생성한다. 후보의 상태, 화면 번들, 검색 API, 저장된 거래 이력과 평면도를 확인한 뒤 운영 트래픽을 전환한다. 일시적인 503은 재시도하며, 후보 검증에 실패하면 현재 운영 리비전이 계속 요청을 처리한다. 전환 후 운영 주소 검증에 실패하면 직전 리비전으로 복구한다. 수동 재실행은 Actions의 `Run workflow`에서 `main`을 선택한다.

운영 화면에서는 6억~10억, 59㎡대 검색을 제출해 검색 결과와 6각형 또는 조건에 맞는 거래가 없다는 안내를 확인할 수 있다.
