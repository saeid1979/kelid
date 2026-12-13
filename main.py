import sys

if __name__ == "__main__":
    if "--bot" in sys.argv:
        from kelid.headless import run_bot
        sys.exit(run_bot())
    from kelid.app import main
    main()
