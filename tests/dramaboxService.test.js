import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDramaboxService, normalizeCoverUrl } from '../src/services/dramaboxService.js';

test('createDramaboxService exposes all required interface methods', () => {
  const service = createDramaboxService({ language: 'en' });
  
  assert.equal(typeof service.getHomepage, 'function');
  assert.equal(typeof service.getLatest, 'function');
  assert.equal(typeof service.getTrending, 'function');
  assert.equal(typeof service.getCategories, 'function');
  assert.equal(typeof service.getCategoryDramas, 'function');
  assert.equal(typeof service.search, 'function');
  assert.equal(typeof service.getSearchSuggestions, 'function');
  assert.equal(typeof service.getDramaDetail, 'function');
  assert.equal(typeof service.getChapters, 'function');
  assert.equal(typeof service.getStreamUrl, 'function');
  assert.equal(typeof service.getToken, 'function');
  assert.equal(typeof service.ping, 'function');
});

test('createDramaboxService formats response envelopes consistently', async () => {
  const mockClient = {
    getCategories: async () => ({
      success: true,
      data: [{ typeTwoId: 123, typeTwoName: 'Romance' }]
    }),
    getDramaDetail: async () => ({
      success: false,
      message: 'Network timeout'
    })
  };

  const service = createDramaboxService({}, mockClient);
  
  const successRes = await service.getCategories(1, 10);
  assert.equal(successRes.success, true);
  assert.deepEqual(successRes.data, [{ typeTwoId: 123, typeTwoName: 'Romance', id: 123, name: 'Romance' }]);

  const failRes = await service.getDramaDetail('999999');
  assert.equal(failRes.success, false);
  assert.match(failRes.message, /Network timeout/);
});

test('getStreamUrl returns the exact zhadevv schema with video details', async () => {
  const service = createDramaboxService();
  const res = await service.getStreamUrl('42000033485', 1);
  assert.equal(res.success, true);
  assert.equal(res.creator, 'zhadevv');
  assert.equal(res.message, null);
  assert.deepEqual(res.metadata, {});
  assert.equal(res.data.status, 'success');
  assert.equal(res.data.apiBy, 'dramabox');
  assert.equal(String(res.data.data.bookId), '42000033485');
  assert.ok(res.data.data.allEps > 0);
  assert.equal(res.data.data.chapter.index, 1);
  assert.ok(res.data.data.chapter.id);
  assert.ok(res.data.data.chapter.video.mp4.includes('.mp4'));
  assert.ok(res.data.data.chapter.video.m3u8 === null || typeof res.data.data.chapter.video.m3u8 === 'string');
});

test('normalizeCoverUrl strips dramaboxdb resize suffixes and preserves other URLs', () => {
  assert.equal(
    normalizeCoverUrl('https://thwztchapter.dramaboxdb.com/data/cppartner/4x2/42x0/420x0/42000037614/42000037614.jpg@w=240&h=400'),
    'https://thwztchapter.dramaboxdb.com/data/cppartner/4x2/42x0/420x0/42000037614/42000037614.jpg'
  );
  assert.equal(
    normalizeCoverUrl('https://thwztvideo.dramaboxdb.com/43/4x1/41x6/416x7/41673000024/702136234_1/702136234.mp4.jpg@w=100&h=135'),
    'https://thwztvideo.dramaboxdb.com/43/4x1/41x6/416x7/41673000024/702136234_1/702136234.mp4.jpg'
  );
  assert.equal(
    normalizeCoverUrl('https://example.com/poster@2x.jpg'),
    'https://example.com/poster@2x.jpg'
  );
  assert.equal(normalizeCoverUrl(''), '');
});

test('createDramaboxService normalizes book and chapter cover URLs across responses', async () => {
  const dirtyCover = 'https://thwztchapter.dramaboxdb.com/data/cppartner/4x2/42x0/420x0/42000037614/42000037614.jpg@w=240&h=400';
  const cleanCover = 'https://thwztchapter.dramaboxdb.com/data/cppartner/4x2/42x0/420x0/42000037614/42000037614.jpg';

  const mockClient = {
    getBooksByCategory: async () => ({
      success: true,
      data: [{
        bookId: '42000037614',
        bookName: 'Test Drama',
        cover: dirtyCover
      }]
    }),
    getHomepage: async () => ({
      success: true,
      data: {
        latest: [{ bookId: '1', bookName: 'Latest', cover: dirtyCover }],
        trending: { records: [{ bookId: '2', bookName: 'Trending', coverWap: dirtyCover }] },
        recommended: [{ bookId: '3', bookName: 'Recommended', cover: dirtyCover }]
      }
    }),
    getDramaDetail: async () => ({
      success: true,
      data: {
        bookId: '42000037614',
        bookName: 'Detail Drama',
        cover: dirtyCover,
        extraField: 'preserved',
        recommends: [{ bookId: '99', bookName: 'Rec', cover: dirtyCover }]
      }
    }),
    getRelatedDramas: async () => ({
      success: true,
      data: [{ bookId: '99', bookName: 'Related', coverWap: dirtyCover }]
    }),
    getChapters: async () => ({
      success: true,
      data: {
        chapters: [{ chapterId: '10', chapterIndex: 1, cover: dirtyCover }]
      }
    })
  };

  const service = createDramaboxService({}, mockClient);

  const catRes = await service.getBooksByCategory(0, 1, 10);
  assert.equal(catRes.success, true);
  assert.equal(catRes.data[0].cover, cleanCover);
  assert.equal(catRes.data[0].coverWap, cleanCover);

  const homeRes = await service.getHomepage();
  assert.equal(homeRes.success, true);
  assert.equal(homeRes.data.latest[0].cover, cleanCover);
  assert.equal(homeRes.data.trending.records[0].cover, cleanCover);
  assert.equal(homeRes.data.recommended[0].coverWap, cleanCover);

  const detailRes = await service.getDramaDetail('42000037614');
  assert.equal(detailRes.success, true);
  assert.equal(detailRes.data.cover, cleanCover);
  assert.equal(detailRes.data.coverWap, cleanCover);
  assert.equal(detailRes.data.extraField, 'preserved');
  assert.equal(detailRes.data.recommends[0].cover, cleanCover);

  const relRes = await service.getRelatedDramas('42000037614');
  assert.equal(relRes.success, true);
  assert.equal(relRes.data[0].cover, cleanCover);

  const chRes = await service.getChapters('42000037614');
  assert.equal(chRes.success, true);
  assert.equal(chRes.data.chapters[0].cover, cleanCover);
});

test('createDramaboxService search, suggest, and popular fall back gracefully when sapi fails with 403', async () => {
  const mockClient = {
    searchDrama: async () => {
      throw new Error('Token generation failed: HTTP 403');
    },
    suggestSearch: async () => ({
      success: false,
      data: null,
      message: 'search suggest: Token generation failed: HTTP 403'
    }),
    getPopularSearch: async () => ({
      success: false,
      data: null,
      message: 'fetch popular search: Token generation failed: HTTP 403'
    }),
    getTrending: async () => ({
      success: true,
      data: {
        records: [{ bookId: '500', bookName: 'Trending Fallback', cover: 'https://thwztchapter.dramaboxdb.com/a.jpg@w=240&h=400' }]
      }
    })
  };
  const service = createDramaboxService({ language: 'in' }, mockClient);

  const searchRes = await service.search('cinta', 1, 5);
  assert.equal(searchRes.success, true);
  assert.ok(Array.isArray(searchRes.data));
  assert.ok(searchRes.data.length > 0 && searchRes.data.length <= 5, 'Expected 1..5 fallback search results');
  assert.ok(searchRes.data[0].bookId);
  assert.ok(searchRes.data[0].bookName);
  assert.ok(!/@w=/i.test(searchRes.data[0].cover || ''));

  const suggestRes = await service.getSearchSuggestions('cinta');
  assert.equal(suggestRes.success, true);
  assert.ok(Array.isArray(suggestRes.data));
  assert.ok(suggestRes.data.length > 0);

  const popularRes = await service.getPopularSearch();
  assert.equal(popularRes.success, true);
  assert.equal(popularRes.data.records[0].cover, 'https://thwztchapter.dramaboxdb.com/a.jpg');
});
