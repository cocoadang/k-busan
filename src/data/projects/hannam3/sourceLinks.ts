const cafeId = '170900000100e11';
export const HANNAM3_SOURCES = {
  association: `https://cleanup.seoul.go.kr/assc/scrin-bbs/execute.do?cafeId=${cafeId}`,
  layout: `https://cleanup.seoul.go.kr/cafe/mastr-cleanup-bsnsSumry/execute.do?cafeId=${cafeId}&div=posImage&stepSeCode=103`,
  unitPlans: `https://cleanup.seoul.go.kr/service/opendata/cafeOthbc/vscrCafe.do?cafeId=${cafeId}&othbcIemSn=205`,
  planNotice: 'https://www.eum.go.kr/web/gs/gv/gvGosiDet.jsp?seq=614678',
  siteStart: 'https://www.seoul.go.kr/news/news_report.do?nttNo=471107',
  constructionScope: 'https://mediahub.seoul.go.kr/archives/2020238',
  infrastructureBid: `https://cleanup.seoul.go.kr/assc/bidpblanc/vscr.do?cafeId=${cafeId}&cpage=1&othbcListSn=1075394`,
} as const;
