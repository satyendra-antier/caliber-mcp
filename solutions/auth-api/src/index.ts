import { createApp } from './app';
import { createAuthService } from './auth';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  throw new Error('JWT_SECRET is required');
}

const app = createApp(createAuthService({ jwtSecret }));
const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`auth api listening ${port}`);
});
