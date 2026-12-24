# 달모아

열두 달의 사진을 한 장에 모아 한 해를 돌아보는 웹입니다.

- 사진의 촬영일을 읽어 월별로 자동 배치하고, 원하는 대로 고칠 수 있습니다.
- 사진이 없는 달은 빼고 나머지로 빈칸 없이 채웁니다.
- 한 해 키워드, 한 해 문구, 월별 키워드는 각각 선택입니다.
- 서버가 없습니다. 사진은 기기 안에서만 처리되고, 창을 닫으면 아무것도 남지 않습니다.

## 실행

`index.html`을 브라우저로 열면 됩니다. 설치나 빌드가 필요 없습니다.

## 테스트

```bash
node --test
```

## 구성

| 위치 | 내용 |
|---|---|
| `js/core.js` | 촬영일 해석, 월별 배치, 콜라주 칸 계산 |
| `js/draw.js` | 콜라주 그리기 |
| `js/app.js` | 화면 동작 |
| `vendor/` | [exifr](https://github.com/MikeKovarik/exifr)(MIT), [Pretendard](https://github.com/orioncactus/pretendard)(OFL) |
| `docs/` | 기획안, 작업 계획안 |
