# Endpoints (users / posts / comments)

| Method | Path | Notes |
|--------|------|-------|
| POST | `/users` | register |
| GET | `/users/{userId}` | profile |
| PATCH | `/users/{userId}` | sparse update |
| GET | `/posts` | cursor-paginated feed |
| POST | `/posts` | create (auth) |
| GET | `/posts/{postId}` | read |
| PUT | `/posts/{postId}` | full replace title+body |
| DELETE | `/posts/{postId}` | delete |
| GET | `/posts/{postId}/comments` | list under post |
| POST | `/posts/{postId}/comments` | create under post |
| PATCH | `/comments/{commentId}` | edit by global id |
| DELETE | `/comments/{commentId}` | delete by global id |

Auth: `Authorization: Bearer <token>` on mutations and private reads.
