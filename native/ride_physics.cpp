// 버스 안의 흔들림 계산 (C++ → WebAssembly). 만들기: native/build_ride.ps1 → public/wasm/ride.wasm
// 같은 식의 자바스크립트 판: src/engine/ridePhysics.js (wasm을 못 여는 곳에서 대신 씀. 결과가 같은지 tests/engine/ridePhysics.test.js 에서 확인)
//
// 버스 몸체 = 스프링 셋(들썩·앞뒤 기울기·좌우 기울기), 손잡이 = 매달린 진자, 앉은 사람 = 허리에서 버티는 뒤집힌 진자, 내 머리 = 스프링
// 빠르기(v)만 넣으면 가속도를 구해 모두에 관성으로 전함: 서면 앞으로, 출발하면 뒤로 쏠림
// 단위: m·s·rad. 한 걸음 1/240초로 나눠 풀어서 화면이 느려도 결과가 같음
typedef unsigned int u32;

namespace {
const int MAX = 12;
const double H = 1.0 / 240.0, G = 9.81, CRUISE = 11.0;

double out_[6 + MAX * 2];     // 들썩, 앞뒤, 좌우, 머리(옆·위·앞), 그다음 손잡이·사람마다 [앞뒤 각, 좌우 각]
double body[3], bodyV[3];     // heave, pitch, roll
double head[3], headV[3];     // 옆, 위, 앞
double ang[MAX][2], angV[MAX][2];
double accel, lastV, road, drift, toBump, left_;
int straps, people;
u32 seed;

double rnd() { // 0~1, 자바스크립트 판과 같은 순서
  seed = seed * 1664525u + 1013904223u;
  return (double)(seed >> 8) / 16777216.0;
}
double clamp(double x, double m) { return x > m ? m : x < -m ? -m : x; }
double sine(double x) { double q = x * x; return x * (1.0 - q / 6.0 * (1.0 - q / 20.0 * (1.0 - q / 42.0 * (1.0 - q / 72.0)))); }
double cosine(double x) { double q = x * x; return 1.0 - q / 2.0 * (1.0 - q / 12.0 * (1.0 - q / 30.0 * (1.0 - q / 56.0))); }
/** 제자리로 돌아오려는 스프링 한 걸음: w = 흔들리는 빠르기(rad/s), z = 잦아드는 정도, push = 미는 힘 */
void spring(double &x, double &v, double w, double z, double push) {
  v += (push - w * w * x - 2.0 * z * w * v) * H;
  x += v * H;
}

void tick(double v) {
  double run = clamp(v / CRUISE, 1.4);
  double a = (v - lastV) / H; lastV = v;
  accel += (clamp(a, 9.0) - accel) * (H * 14.0);             // 갑자기 튀지 않게 부드럽게
  road += ((rnd() - 0.5) * 9.0 * run - road) * (H * 22.0);   // 울퉁불퉁한 길
  drift += ((rnd() - 0.5) * 30.0 * run - drift) * (H * 1.6); // 차선 안에서 천천히 좌우로
  double bump = 0.0;
  toBump -= v * H;
  if (toBump <= 0.0) { toBump = 16.0 + rnd() * 34.0; bump = -0.10 * run; } // 이음매·맨홀

  bodyV[0] += bump;
  spring(body[0], bodyV[0], 8.2, 0.26, road * 1.1);
  spring(body[1], bodyV[1], 5.6, 0.30, accel * 0.19 + bump * 1.2);
  spring(body[2], bodyV[2], 5.0, 0.24, drift * 0.16 + road * 0.05);

  double lat = drift * 0.55 - body[2] * G;
  headV[1] += bump * 0.55;
  spring(head[0], headV[0], 5.2, 0.42, -lat * 0.40);
  spring(head[1], headV[1], 9.0, 0.34, -bodyV[0] * 5.0);
  spring(head[2], headV[2], 4.4, 0.46, -accel * 0.42);

  for (int i = 0; i < straps; i++) {
    double L = 0.24 + 0.025 * (i % 4);
    double *q = ang[i], *w = angV[i];
    w[0] += (-(G / L) * sine(q[0]) - (accel / L) * cosine(q[0]) - 1.25 * w[0] + bodyV[1] * 1.5) * H;
    w[1] += (-(G / L) * sine(q[1]) - (lat / L) * cosine(q[1]) - 1.15 * w[1] + road * (0.7 + 0.12 * (i % 3))) * H;
    q[0] = clamp(q[0] + w[0] * H, 1.1);
    q[1] = clamp(q[1] + w[1] * H, 1.1);
  }
  for (int j = 0; j < people; j++) {
    double *q = ang[straps + j], *w = angV[straps + j];
    double stiff = 4.6 + 0.5 * (j % 3);
    spring(q[0], w[0], stiff, 0.36, -accel * (0.62 + 0.08 * (j % 2)) + bodyV[1] * 1.2);
    spring(q[1], w[1], stiff * 0.92, 0.32, -lat * 0.50 + road * 0.10);
    q[0] = clamp(q[0], 0.5); q[1] = clamp(q[1], 0.5);
  }
}
}

extern "C" {
__attribute__((export_name("reset"))) void reset(int nStraps, int nPeople, u32 s) {
  straps = nStraps < 0 ? 0 : nStraps > MAX ? MAX : nStraps;
  people = nPeople < 0 ? 0 : nPeople > MAX - straps ? MAX - straps : nPeople;
  seed = s; accel = lastV = road = drift = left_ = 0.0; toBump = 20.0;
  for (int i = 0; i < 3; i++) body[i] = bodyV[i] = head[i] = headV[i] = 0.0;
  for (int i = 0; i < MAX; i++) ang[i][0] = ang[i][1] = angV[i][0] = angV[i][1] = 0.0;
  for (int i = 0; i < 6 + MAX * 2; i++) out_[i] = 0.0;
}
/** 달리는 도중에 시작: 처음 빠르기를 알려 줘서 갑자기 출발한 것처럼 흔들리지 않게 */
__attribute__((export_name("cruise"))) void cruise(double v) { lastV = v; }
/** 버스가 덜컥 (움직이는데 일어났을 때 등): 모두 앞으로 쏠렸다 돌아옴 */
__attribute__((export_name("kick"))) void kick(double power) {
  headV[2] += 0.9 * power; headV[1] -= 0.25 * power; bodyV[1] -= 0.10 * power;
  for (int i = 0; i < straps; i++) angV[i][0] += 3.2 * power;
  for (int j = 0; j < people; j++) angV[straps + j][0] += 0.8 * power;
}
/** dt초 동안 빠르기 v로 (1/240초씩 나눠 풂). 돌려주는 값 = 결과가 있는 자리 */
__attribute__((export_name("step"))) double *step(double v, double dt) {
  left_ += dt > 0.25 ? 0.25 : dt < 0.0 ? 0.0 : dt;
  int n = (int)(left_ / H + 1e-9);
  double from = lastV;
  for (int i = 1; i <= n; i++) tick(from + (v - from) * i / n);
  left_ -= n * H;
  for (int i = 0; i < 3; i++) { out_[i] = body[i]; out_[3 + i] = head[i]; }
  for (int i = 0; i < straps + people; i++) { out_[6 + i * 2] = ang[i][0]; out_[7 + i * 2] = ang[i][1]; }
  return out_;
}
}
