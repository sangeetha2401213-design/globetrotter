import os

class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY") or "change_this_secret"
    MYSQL_HOST = "localhost"
    MYSQL_USER = "root"
    MYSQL_PASSWORD = "Sangeetha@123"
    MYSQL_DB = "globetrotter"
    MYSQL_CURSORCLASS = "DictCursor"
import os

class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY") or "change_this_secret"
    MYSQL_HOST = "localhost"
    MYSQL_USER = "root"
    MYSQL_PASSWORD = "Sangeetha@123"
    MYSQL_DB = "globetrotter"
    MYSQL_CURSORCLASS = "DictCursor"

    # Flask-Mail config (use your provider or Mailtrap/Gmail)
    MAIL_SERVER = "smtp.gmail.com"
    MAIL_PORT = 587
    MAIL_USE_TLS = True
    MAIL_USERNAME = os.environ.get("MAIL_USERNAME")  # your email
    MAIL_PASSWORD = os.environ.get("MAIL_PASSWORD")  # app password
    MAIL_DEFAULT_SENDER = os.environ.get("MAIL_DEFAULT_SENDER") or "noreply@globetrotter.com"
