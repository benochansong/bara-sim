import {useT} from '../stores/editor'
export default function Workspace(){return <main>{useT()('Viewport in development · control preview only','뷰포트 개발 중 · 제어 상태 미리보기')}</main>}
