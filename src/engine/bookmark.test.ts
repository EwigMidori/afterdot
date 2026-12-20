import { expect, it } from 'vitest'
import { currentBookmark } from './bookmark'

it('排版改变后按书签首字符匹配，忽略相邻页面和其他章节', () => {
  const mark = { cfi: 'epubcfi(/6/4!/4/2,/1:20,/1:90)' }
  expect(currentBookmark([mark], 'epubcfi(/6/4!/4/2,/1:10,/1:47)')).toBe(mark)
  expect(currentBookmark([mark], 'epubcfi(/6/4!/4/2,/1:0,/1:20)')).toBeUndefined()
  expect(currentBookmark([mark], 'epubcfi(/6/4!/4/2,/1:21,/1:95)')).toBeUndefined()
  expect(currentBookmark([mark], 'epubcfi(/6/6!/4/2,/1:10,/1:47)')).toBeUndefined()
})
