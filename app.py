from flask import Flask, render_template, request, redirect, url_for, session, jsonify
import mysql.connector
from werkzeug.security import generate_password_hash, check_password_hash
from datetime import datetime, date
from functools import wraps
from config import Config

app = Flask(__name__)
app.config.from_object(Config)

# ---------- DATABASE CONNECTION ----------
def get_db():
    return mysql.connector.connect(
        host=app.config["MYSQL_HOST"],
        user=app.config["MYSQL_USER"],
        password=app.config["MYSQL_PASSWORD"],
        database=app.config["MYSQL_DB"]
    )

# ---------- AUTH HELPERS ----------
def current_user():
    if "user_id" in session:
        conn = get_db()
        cur = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT id, username, email FROM users WHERE id=%s",
            (session["user_id"],)
        )
        user = cur.fetchone()
        cur.close()
        conn.close()
        return user
    return None

def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            return redirect(url_for("login"))
        return fn(*args, **kwargs)
    return wrapper

# ---------- UI ROUTES ----------
@app.route("/")
def index():
    if "user_id" in session:
        return redirect(url_for("dashboard"))
    return redirect(url_for("login"))

@app.route("/login", methods=["GET", "POST"])
def login():
    msg = ""
    if request.method == "POST":
        email = request.form.get("email")
        password = request.form.get("password")

        conn = get_db()
        cur = conn.cursor(dictionary=True)
        cur.execute("SELECT * FROM users WHERE email=%s", (email,))
        account = cur.fetchone()
        cur.close()
        conn.close()

        if account and check_password_hash(account["password_hash"], password):
            session["user_id"] = account["id"]
            session["username"] = account["username"]
            return redirect(url_for("dashboard"))
        else:
            msg = "Invalid email or password"

    return render_template("login.html", msg=msg)

@app.route("/register", methods=["GET", "POST"])
def register():
    msg = ""
    if request.method == "POST":
        username = request.form.get("username")
        email = request.form.get("email")
        password = request.form.get("password")

        conn = get_db()
        cur = conn.cursor(dictionary=True)
        cur.execute("SELECT id FROM users WHERE email=%s", (email,))
        existing = cur.fetchone()

        if existing:
            msg = "Account with this email already exists."
        else:
            pwd_hash = generate_password_hash(password)
            cur.execute(
                "INSERT INTO users (username, email, password_hash) VALUES (%s,%s,%s)",
                (username, email, pwd_hash),
            )
            conn.commit()
            msg = "Registered successfully. Please login."

        cur.close()
        conn.close()

    return render_template("register.html", msg=msg)

@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("login"))

@app.route("/forgot-password", methods=["GET", "POST"])
def forgot_password():
    msg = ""
    if request.method == "POST":
        email = request.form.get("email")

        conn = get_db()
        cur = conn.cursor(dictionary=True)
        cur.execute("SELECT id FROM users WHERE email=%s", (email,))
        user = cur.fetchone()
        cur.close()
        conn.close()

        if user:
            return redirect(url_for("reset_password", user_id=user["id"]))
        else:
            msg = "No account found with this email."

    return render_template("forgot_password.html", msg=msg)

@app.route("/reset-password/<int:user_id>", methods=["GET", "POST"])
def reset_password(user_id):
    msg = ""
    if request.method == "POST":
        new_password = request.form.get("password")
        pwd_hash = generate_password_hash(new_password)

        conn = get_db()
        cur = conn.cursor()
        cur.execute(
            "UPDATE users SET password_hash=%s WHERE id=%s",
            (pwd_hash, user_id),
        )
        conn.commit()
        cur.close()
        conn.close()

        return redirect(url_for("login"))

    return render_template("reset_password.html", msg=msg)

@app.route("/dashboard")
@login_required
def dashboard():
    user = current_user()

    conn = get_db()
    cur = conn.cursor(dictionary=True)
    cur.execute(
        "SELECT * FROM trips WHERE user_id=%s ORDER BY trip_date ASC",
        (user["id"],),
    )
    trips = cur.fetchall()
    cur.close()
    conn.close()

    upcoming = [t for t in trips if t["status"] == "upcoming"]
    completed = [t for t in trips if t["status"] == "completed"]

    countdown_trip = upcoming[0] if upcoming else None
    days_left = None
    if countdown_trip:
        days_left = (countdown_trip["trip_date"] - date.today()).days

    return render_template(
        "dashboard.html",
        username=user["username"],
        upcoming=upcoming,
        completed=completed,
        countdown_trip=countdown_trip,
        days_left=days_left,
    )

@app.route("/plan/destination")
@login_required
def plan_destination():
    return render_template("plan_destination.html", username=session.get("username"))

@app.route("/plan/budget")
@login_required
def plan_budget():
    return render_template("plan_budget.html", username=session.get("username"))

@app.route("/trip-history")
@login_required
def trip_history():
    user = current_user()
    conn = get_db()
    cur = conn.cursor(dictionary=True)
    cur.execute(
        "SELECT * FROM trips WHERE user_id=%s ORDER BY trip_date DESC",
        (user["id"],),
    )
    trips = cur.fetchall()
    cur.close()
    conn.close()
    return render_template("trip_history.html", trips=trips)

# ---------- REST APIs ----------
@app.route("/api/locations")
@login_required
def api_locations():
    conn = get_db()
    cur = conn.cursor(dictionary=True)
    cur.execute("SELECT * FROM locations")
    locations = cur.fetchall()
    cur.close()
    conn.close()
    return jsonify(locations)

@app.route("/api/trips", methods=["POST"])
@login_required
def api_create_trip():
    data = request.get_json()
    user_id = session["user_id"]

    trip_date = datetime.strptime(data["trip_date"], "%Y-%m-%d").date()
    total_budget = (
        float(data["travel_cost"])
        + float(data["food_cost"])
        + float(data["accommodation_cost"])
    )

    conn = get_db()
    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO trips
        (user_id, trip_name, start_location, destination, trip_date, days,
         total_distance_km, travel_cost, food_cost, accommodation_cost,
         total_budget, status)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,'upcoming')
        """,
        (
            user_id,
            data["trip_name"],
            data["start_location"],
            data.get("destination"),
            trip_date,
            int(data["days"]),
            float(data["total_distance"]),
            float(data["travel_cost"]),
            float(data["food_cost"]),
            float(data["accommodation_cost"]),
            total_budget,
        ),
    )
    trip_id = cur.lastrowid

    for idx, place in enumerate(data["places"]):
        cur.execute(
            "INSERT INTO trip_places (trip_id, location_id, custom_place_name, order_index) "
            "VALUES (%s,%s,%s,%s)",
            (trip_id, place.get("location_id"), place.get("custom_name"), idx),
        )

    conn.commit()
    cur.close()
    conn.close()
    return jsonify({"message": "Trip saved", "trip_id": trip_id})

@app.route("/api/suggest-destinations", methods=["POST"])
@login_required
def api_suggest_destinations():
    data = request.get_json()
    budget = float(data["budget"])
    days = int(data["days"])

    conn = get_db()
    cur = conn.cursor(dictionary=True)
    cur.execute("SELECT * FROM locations")
    locations = cur.fetchall()
    cur.close()
    conn.close()

    suggestions = []
    for loc in locations:
        total = (
            float(loc["base_travel_cost"])
            + float(loc["base_food_cost_per_day"]) * days
            + float(loc["base_accommodation_cost_per_day"]) * days
        )
        if total <= budget:
            suggestions.append(
                {
                    "id": loc["id"],
                    "name": loc["name"],
                    "city": loc["city"],
                    "country": loc["country"],
                    "estimated_total": total,
                }
            )

    return jsonify(suggestions)

if __name__ == "__main__":
    app.run(debug=True)
