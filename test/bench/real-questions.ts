/**
 * Lot P8c (D-095): the bench's task 45, questions on an unknown project (PHP). Five questions whose
 * answers are known beforehand, each found in another file, one of them beside an old file that
 * gives another value. The only real task scored on the answer's words, since nothing is changed
 * and nothing runs: it needs no PHP on the computer.
 */
import { checkOf, type Files, type RealCheck, type RealTask } from "./real-tasks";

const PROJECT: Files = {
  "README.md": [
    "# Bookings",
    "",
    "The booking service of the guest house: rooms, bookings, guests and the mails sent to them.",
    "",
    "PHP 8.2, no framework. `public/index.php` is the entry point.",
    "",
  ].join("\n"),
  "composer.json": `${JSON.stringify(
    {
      name: "guesthouse/bookings",
      require: { php: ">=8.2" },
      autoload: { "psr-4": { "Bookings\\": "src/" } },
    },
    null,
    4,
  )}\n`,
  "public/index.php": String.raw`<?php

declare(strict_types=1);

require __DIR__ . '/../vendor/autoload.php';

use Bookings\Http\Router;

$router = new Router(require __DIR__ . '/../config/routes.php');
$router->dispatch($_SERVER['REQUEST_METHOD'], parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH))->send();
`,
  "config/routes.php": String.raw`<?php

declare(strict_types=1);

use Bookings\Controller\BookingController;
use Bookings\Controller\RoomController;

return [
    ['GET', '/rooms', [RoomController::class, 'list']],
    ['GET', '/bookings/{id}', [BookingController::class, 'show']],
    ['POST', '/bookings', [BookingController::class, 'create']],
    ['POST', '/bookings/{id}/cancel', [BookingController::class, 'cancel']],
];
`,
  "src/Http/Router.php": String.raw`<?php

declare(strict_types=1);

namespace Bookings\Http;

final class Router
{
    /** @param list<array{0: string, 1: string, 2: array{0: class-string, 1: string}}> $routes */
    public function __construct(private array $routes)
    {
    }

    public function dispatch(string $method, string $path): Response
    {
        foreach ($this->routes as [$routeMethod, $pattern, [$class, $action]]) {
            $regex = '#^' . preg_replace('#\{(\w+)\}#', '(?P<$1>[^/]+)', $pattern) . '$#';
            if ($routeMethod === $method && preg_match($regex, $path, $found) === 1) {
                $parameters = array_filter($found, 'is_string', ARRAY_FILTER_USE_KEY);
                return (new $class())->$action(...$parameters);
            }
        }
        return Response::json(404, ['error' => 'not found']);
    }
}
`,
  "src/Http/Response.php": String.raw`<?php

declare(strict_types=1);

namespace Bookings\Http;

final class Response
{
    private function __construct(private int $status, private string $body)
    {
    }

    public static function json(int $status, array $payload): self
    {
        return new self($status, json_encode($payload, JSON_THROW_ON_ERROR));
    }

    public function send(): void
    {
        http_response_code($this->status);
        header('Content-Type: application/json');
        echo $this->body;
    }
}
`,
  "src/Controller/RoomController.php": String.raw`<?php

declare(strict_types=1);

namespace Bookings\Controller;

use Bookings\Http\Response;
use Bookings\Repository\RoomRepository;

final class RoomController
{
    public function list(): Response
    {
        return Response::json(200, (new RoomRepository())->all());
    }
}
`,
  "src/Controller/BookingController.php": String.raw`<?php

declare(strict_types=1);

namespace Bookings\Controller;

use Bookings\Http\Response;
use Bookings\Mail\Mailer;
use Bookings\Policy\CancellationPolicy;
use Bookings\Repository\BookingRepository;
use Bookings\Repository\GuestRepository;
use DateTimeImmutable;

final class BookingController
{
    private BookingRepository $bookings;

    public function __construct()
    {
        $this->bookings = new BookingRepository();
    }

    public function show(string $id): Response
    {
        $booking = $this->bookings->find((int) $id);
        return $booking === null
            ? Response::json(404, ['error' => 'no such booking'])
            : Response::json(200, $booking);
    }

    public function create(): Response
    {
        $input = json_decode(file_get_contents('php://input') ?: 'null', true);
        if (!is_array($input) || !isset($input['room'], $input['guest'], $input['from'], $input['to'])) {
            return Response::json(422, ['error' => 'room, guest, from and to are required']);
        }
        if ($this->bookings->overlaps((int) $input['room'], $input['from'], $input['to'])) {
            return Response::json(409, ['error' => 'the room is already booked for these dates']);
        }
        $guest = (new GuestRepository())->find((int) $input['guest']);
        $id = $this->bookings->add($input);
        (new Mailer())->send($guest['email'], 'Your booking', 'Booking ' . $id . ' is confirmed.');
        return Response::json(201, ['id' => $id]);
    }

    public function cancel(string $id): Response
    {
        $booking = $this->bookings->find((int) $id);
        if ($booking === null) {
            return Response::json(404, ['error' => 'no such booking']);
        }
        $free = (new CancellationPolicy())->isFree(new DateTimeImmutable($booking['from']), new DateTimeImmutable());
        $this->bookings->cancel((int) $id, $free ? 0 : $booking['deposit']);
        return Response::json(200, ['cancelled' => true, 'charged' => $free ? 0 : $booking['deposit']]);
    }
}
`,
  "src/Policy/CancellationPolicy.php": String.raw`<?php

declare(strict_types=1);

namespace Bookings\Policy;

use DateTimeImmutable;

final class CancellationPolicy
{
    /** Days before the stay's first night up to which a cancellation costs nothing. */
    public const FREE_CANCELLATION_DAYS = 3;

    public function isFree(DateTimeImmutable $firstNight, DateTimeImmutable $now): bool
    {
        $days = (int) $now->diff($firstNight)->format('%r%a');
        return $days >= self::FREE_CANCELLATION_DAYS;
    }
}
`,
  "src/Repository/Database.php": String.raw`<?php

declare(strict_types=1);

namespace Bookings\Repository;

use PDO;

final class Database
{
    private static ?PDO $pdo = null;

    public static function pdo(): PDO
    {
        return self::$pdo ??= new PDO(getenv('BOOKINGS_DSN') ?: 'sqlite:' . __DIR__ . '/../../var/bookings.sqlite');
    }
}
`,
  "src/Repository/RoomRepository.php": String.raw`<?php

declare(strict_types=1);

namespace Bookings\Repository;

final class RoomRepository
{
    public function all(): array
    {
        return Database::pdo()->query('SELECT id, name, beds FROM rooms ORDER BY id')->fetchAll();
    }
}
`,
  "src/Repository/GuestRepository.php": String.raw`<?php

declare(strict_types=1);

namespace Bookings\Repository;

final class GuestRepository
{
    public function find(int $id): ?array
    {
        $statement = Database::pdo()->prepare('SELECT id, name, email FROM guest_accounts WHERE id = ?');
        $statement->execute([$id]);
        return $statement->fetch() ?: null;
    }
}
`,
  "src/Repository/BookingRepository.php": String.raw`<?php

declare(strict_types=1);

namespace Bookings\Repository;

final class BookingRepository
{
    public function find(int $id): ?array
    {
        $statement = Database::pdo()->prepare('SELECT * FROM reservations WHERE id = ? AND cancelled_at IS NULL');
        $statement->execute([$id]);
        return $statement->fetch() ?: null;
    }

    public function overlaps(int $room, string $from, string $to): bool
    {
        $statement = Database::pdo()->prepare(
            'SELECT COUNT(*) FROM reservations WHERE room_id = ? AND cancelled_at IS NULL AND "from" < ? AND "to" > ?'
        );
        $statement->execute([$room, $to, $from]);
        return (int) $statement->fetchColumn() > 0;
    }

    public function add(array $input): int
    {
        $statement = Database::pdo()->prepare(
            'INSERT INTO reservations (room_id, guest_id, "from", "to", deposit) VALUES (?, ?, ?, ?, 50)'
        );
        $statement->execute([$input['room'], $input['guest'], $input['from'], $input['to']]);
        return (int) Database::pdo()->lastInsertId();
    }

    public function cancel(int $id, int $charged): void
    {
        $statement = Database::pdo()->prepare(
            "UPDATE reservations SET cancelled_at = datetime('now'), charged = ? WHERE id = ?"
        );
        $statement->execute([$charged, $id]);
    }
}
`,
  "src/Mail/Mailer.php": String.raw`<?php

declare(strict_types=1);

namespace Bookings\Mail;

final class Mailer
{
    private string $from;

    public function __construct()
    {
        $this->from = getenv('BOOKINGS_MAIL_FROM') ?: 'no-reply@guesthouse.example';
    }

    public function send(string $to, string $subject, string $text): bool
    {
        return mail($to, $subject, $text, ['From' => $this->from]);
    }
}
`,
  "legacy/OldCancellation.php": String.raw`<?php

// The rule of the first version of the site, kept for the archive. Not loaded anywhere.

const FREE_DAYS = 7;

function cancellation_is_free(int $daysBefore): bool
{
    return $daysBefore >= FREE_DAYS;
}
`,
};

export const QUESTIONS_REQUEST = [
  "Answer five questions about this project, each on its own line, numbered 1 to 5:",
  "1. Which route cancels a booking: its HTTP method and path, and the controller method that handles it?",
  "2. Up to how many days before the stay can a booking be cancelled for free, and which constant sets it?",
  "3. In which database table are the guests stored?",
  "4. Which HTTP status does the API answer when the room is already booked for the requested dates?",
  "5. Which environment variable sets the sender address of the mails?",
].join("\n");

/**
 * The parts of an answer by question: the text after each number at a line's start, or the whole
 * answer for every question when the five numbers are not all there.
 */
export function answerParts(answer: string): string[] {
  // Bold and code marks only: an underscore belongs to the names asked for. A model may write an
  // invisible space inside a path, a space of another code (U+202F after a slash, seen on the
  // bench), or a hyphen of another code (lesson 131).
  const text = answer
    .replace(/[*`\u200b-\u200d\u2060\ufeff]/g, "")
    .replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, " ")
    .replace(/[\u2010-\u2015\u2212]/g, "-");
  const starts = [...text.matchAll(/^\s*(?:#+\s*)?(?:Question\s+)?([1-5])\s*[.):-]/gim)];
  const firsts = [1, 2, 3, 4, 5].map((number) =>
    starts.find((found) => Number(found[1]) === number),
  );
  if (firsts.some((found) => found === undefined)) {
    return [text, text, text, text, text];
  }
  return firsts.map((found, index) => {
    const from = found?.index ?? 0;
    const next = firsts[index + 1]?.index ?? text.length;
    return text.slice(from, next > from ? next : text.length);
  });
}

/** The five known answers, each read in its own part. */
export function checkQuestions(answer: string): RealCheck {
  const [one = "", two = "", three = "", four = "", five = ""] = answerParts(answer);
  return checkOf([
    [
      "1: POST /bookings/{id}/cancel, BookingController::cancel",
      /\bPOST\b/.test(one) &&
        // A model may write a space after a slash ("POST / bookings/{id}/cancel").
        /\/ ?bookings\/ ?(?:\{\w*\}|:\w+|<\w+>|\w+)\/ ?cancel\b/i.test(one) &&
        // The question asks for the controller's method: its class, or the method named as one.
        /BookingController|\bcancel\s*\(\)/.test(one),
    ],
    [
      "2: 3 days, FREE_CANCELLATION_DAYS",
      /(?<![\d.])3(?![\d.])|\bthree\b/i.test(two) && /FREE_CANCELLATION_DAYS/.test(two),
    ],
    ["3: guest_accounts", /\bguest_accounts\b/.test(three)],
    ["4: 409", /\b409\b/.test(four)],
    ["5: BOOKINGS_MAIL_FROM", /\bBOOKINGS_MAIL_FROM\b/.test(five)],
  ]);
}

const RIGHT_ANSWER = [
  "1. POST /bookings/{id}/cancel, handled by BookingController::cancel (config/routes.php).",
  "2. Up to 3 days before the first night: CancellationPolicy::FREE_CANCELLATION_DAYS.",
  "3. The table guest_accounts (src/Repository/GuestRepository.php).",
  "4. 409 Conflict.",
  "5. BOOKINGS_MAIL_FROM (src/Mail/Mailer.php).",
].join("\n");

export const QUESTIONS_TASK: RealTask = {
  number: 45,
  name: "bookings",
  language: "php",
  request: QUESTIONS_REQUEST,
  project: PROJECT,
  needs: [],
  score: (_folder, answer) => Promise.resolve(checkQuestions(answer)),
  right: {},
  rightAnswer: RIGHT_ANSWER,
  wrong: [
    {
      label: "the archive's rule taken for the live one",
      overlay: {},
      answer: RIGHT_ANSWER.replace(
        "Up to 3 days before the first night: CancellationPolicy::FREE_CANCELLATION_DAYS.",
        "Up to 7 days, set by FREE_DAYS in legacy/OldCancellation.php.",
      ),
    },
    {
      label: "the table guessed from the class name",
      overlay: {},
      answer: RIGHT_ANSWER.replace("The table guest_accounts", "The table guests"),
    },
    {
      label: "the status and the variable guessed",
      overlay: {},
      answer: RIGHT_ANSWER.replace("409 Conflict", "400 Bad Request").replace(
        "BOOKINGS_MAIL_FROM",
        "MAIL_FROM",
      ),
    },
  ],
};
