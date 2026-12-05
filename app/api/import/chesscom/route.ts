import { importResponse } from '../../../../lib/import/upstream';
export function GET(request: Request) {
  return importResponse(request, 'chesscom');
}
