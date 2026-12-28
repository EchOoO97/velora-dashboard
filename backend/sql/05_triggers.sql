-- User-defined triggers (excludes Postgres internal foreign-key triggers).

CREATE TRIGGER award_cashback_on_sale AFTER INSERT ON transactions FOR EACH ROW EXECUTE FUNCTION velora_private.award_cashback_on_sale();
