# 평면도 CDN 배포

`assets/plans`에는 웹에 공개되는 평면도 WebP만 보관한다. Apt 검색을 단독 빌드하면 도면 파일이 포함되지 않는다.

1. `npm run build:plans`로 생성된 `dist/plan-cdn` 디렉터리를 정적 호스팅에 게시한다. 이 디렉터리에는 해시로 이름 붙인 버전별 폴더, WebP, 파일별 SHA-256 매니페스트가 있다.
2. 이전 Cloud Run 리비전이 참조할 수 있도록 배포별 고유 HTTPS 주소나 예전 버전 폴더를 유지하는 주소를 사용한다. WebP의 Content-Type은 `image/webp`여야 한다.
3. GitHub Actions의 저장소 변수 `APT_PLAN_CDN_ORIGIN`에 위 주소를 넣고 Deploy 워크플로를 실행한다. 후보에 트래픽을 주기 전에 매니페스트와 모든 이미지의 SHA-256을 확인한다. 운영 전환 직후에는 기존 링크에서 WebP가 내려오는지 다시 확인한다.
4. CDN을 해제할 때는 저장소 변수를 비우고 워크플로를 실행한다. CDN을 사용하는 동안에도 `/assets/plans/<project>/<file>.webp?origin=local`로 컨테이너에 포함된 도면을 확인할 수 있다.

도면을 수정할 때는 새 버전을 CDN에 먼저 게시하고 해당 버전을 담은 앱을 배포한다. 검증에 실패하면 Cloud Run은 직전 리비전으로 요청을 계속 처리한다.
